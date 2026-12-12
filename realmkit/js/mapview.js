// Realm Kit W4 — the maps on the page: the full-screen map (key 2), the region map (the same map framed on one land),
// the minimap in the corner and the Realm panel's map. One renderer, every zoom (docs/realmkit-research.md §6):
// pieces of the map (js/maptile.js) are drawn in the page's workers at the zoom they are shown at and kept, so the map
// is sharp at any zoom and panning only places pictures; names (js/labels.js) are placed once per zoom step for the
// whole realm and drawn with a halo on top.
//
//   const maps = createMaps({ realm, pool, host, coarse, quality, you, onGo, onClose, lag, travel })
//     you()                    → { x, z, yaw }   where the player / camera is and which way it faces (yaw: 0 = north,
//                                                 clockwise, radians)
//     onGo('fly' | 'walk', x, z)                  the map's "Fly here" / "Walk here"
//     onClose()                                   the map asked to close (Esc, controller B, ✕)
//     travel = false (R8, for games where a walk is a walk): no Fly here / Walk here on the card and no double-tap walk;
//                  the card still names the place (the corner map still asks onGo('map') to open the full map)
//   maps.full.open({ x, z, mpp }?) / close() / isOpen / view {x, z, mpp} / update(dt, inp) / region() / world() / me()
//   maps.mini.on (get / set) / update(dt, mode)   the corner map (north up)
//   maps.drawInto(canvas, view)                   the same picture into any canvas (the panel's map)
//   maps.prefetch()                               the far zoom levels drawn ahead (after the loading screen)
//   maps.setOverlay(fn, label) / maps.overlayOn   W5: a layer drawn over the land under the names (the weather): fn(ctx,
//                                                 view, w, h) in CSS pixels; a toggle button on the full map; maps.refresh()
//   maps.refreshArea([x0, z0, x1, z1])          H4: the ground changed there (a player edit): those pieces drawn again;
//                                                 the player's edits are drawn over the land (roads, pads)
//   maps.stats                                    { openMs, sharpMs, drawMs, drawMax, placeMs, tiles, tileMs }
import { TILE_PX, tileRect, levelFor, maxLevelFor } from './maptile.js';
import { labelItems, placeLabels, STYLES } from './labels.js';
import { SMALL_REALM } from './layout.js';

const OUTSIDE = '#3d5560';          // past the realm's edge (a deep blue-grey: painter's rule, no black)
const INK = '#3e2c1c', PAPER = '#f6efdc';

export function createMaps({ realm, pool, host, coarse = false, quality = 'medium', you, onGo = () => {}, onClose = () => {}, lag = null, travel = true }) {
  const S = realm.size, MAXL = maxLevelFor(S);
  const dprCap = quality === 'low' ? 1.5 : 2;
  const stats = { openMs: 0, sharpMs: 0, drawMs: 0, drawMax: 0, placeMs: 0, placeMax: 0, tiles: 0, tileMs: 0, tileN: 0 };

  // ------------------------------------------------------------------ the pieces: kept, asked for, drawn by workers
  const cache = new Map();           // 'L/i/j' → { bmp, used }
  const pending = new Set(), staleP = new Set();
  let want = [];                     // [{ key, L, i, j, pri }] this frame's wish list, most wanted first
  let useN = 0;
  const MAX_TILES = coarse || quality === 'low' ? 150 : 300;
  const key = (L, i, j) => L + '/' + i + '/' + j;
  function pump(limit, first) {
    for (const t of want) {
      if (pending.size >= limit) break;
      if ((cache.has(t.key) && !cache.get(t.key).stale) || pending.has(t.key)) continue;
      pending.add(t.key);
      const r = tileRect(S, t.L, t.i, t.j);
      pool.call({ op: 'tile', opts: { x0: r.x0, z0: r.z0, span: r.span, px: TILE_PX } }, [], null, first).then(async m => {
        const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(m.img.buffer), TILE_PX, TILE_PX));
        const was = cache.get(t.key); if (was && was.bmp !== bmp) was.bmp.close?.();
        cache.set(t.key, { bmp, used: ++useN, L: t.L, stale: staleP.delete(t.key) });
        stats.tiles = cache.size; stats.tileN++; stats.tileMs += (m.ms - stats.tileMs) / stats.tileN;
        pending.delete(t.key); dirty = true; miniDirty = true;
        if (cache.size > MAX_TILES) evict();
      }).catch(e => { pending.delete(t.key); console.warn('realmkit map piece', e?.message || e); });
    }
  }
  function evict() {
    const old = [...cache.entries()].filter(([, v]) => v.L > 1).sort((a, b) => a[1].used - b[1].used);
    for (const [k, v] of old.slice(0, cache.size - Math.floor(MAX_TILES * 0.85))) { v.bmp.close?.(); cache.delete(k); }
  }

  // ------------------------------------------------------------------ names: placed per zoom step, measured on a canvas
  const items = labelItems(realm);
  const mctx = document.createElement('canvas').getContext('2d');
  const hasSpacing = 'letterSpacing' in mctx;
  const widths = new Map();
  const textOf = (t, st) => (st.caps ? t.toUpperCase() : t);
  function setFont(ctx, st) { ctx.font = st.font; if (hasSpacing) ctx.letterSpacing = (st.spacing || 0) + 'px'; }
  const measure = (text, style) => {
    const k = style + '|' + text; let w = widths.get(k);
    if (w === undefined) { const st = STYLES[style]; setFont(mctx, st); w = mctx.measureText(textOf(text, st)).width; widths.set(k, w); }
    return w;
  };
  const Wd = realm.world;
  const isWater = (x, z) => {
    if (!Wd) return false;
    const i = Math.floor(x / Wd.cell), j = Math.floor(z / Wd.cell);
    if (i < 0 || j < 0 || i >= Wd.N || j >= Wd.N) return false;
    const k = j * Wd.N + i;
    if (Wd.sea[k]) return true;
    const id = Wd.lake[k]; return id >= 0 && !(Wd.lakes?.[id]?.dry);
  };
  const placed = new Map();          // bucket → { labels, markers }
  const bucketOf = mpp => Math.ceil(Math.log2(mpp) * 4 - 1e-9);
  function labelsFor(mpp, scale = 1) {
    const b = bucketOf(mpp), k = b + '|' + scale;
    let p = placed.get(k);
    if (!p) {
      const t0 = performance.now();
      p = placeLabels(items, { size: S, mpp: 2 ** (b / 4), measure, isWater, scale });
      const ms = performance.now() - t0; stats.placeMs = +ms.toFixed(1); stats.placeMax = Math.max(stats.placeMax, +ms.toFixed(1));
      if (ms > 8) lag?.note?.('map names placed ' + Math.round(ms) + ' ms');
      placed.set(k, p);
    }
    return p;
  }

  // ------------------------------------------------------------------ drawing one view into a canvas
  // view = { x, z, mpp } (metres a CSS pixel); w, h CSS pixels; dpr device pixels a CSS pixel
  // the world goes on past the realm's edge (W1): a quarter of a realm of it is drawn, veiled
  // H2 leftovers: a small realm (≤ 12 km, a game's map) shows a clean plain margin instead — at 8 km the far ground past
  // the edge is a coarse grid (51 m cells) and drew as streaks
  const margin = n => (n > 1 && S > SMALL_REALM.maxSize ? Math.ceil(n / 4) : 0);
  function range(L, view, w, h) {
    const n = 2 ** L, span = S / n, m = margin(n);
    const x0 = view.x - w / 2 * view.mpp, z0 = view.z - h / 2 * view.mpp, x1 = view.x + w / 2 * view.mpp, z1 = view.z + h / 2 * view.mpp;
    return { n, span, i0: Math.max(-m, Math.floor(x0 / span)), i1: Math.min(n - 1 + m, Math.floor(x1 / span)), j0: Math.max(-m, Math.floor(z0 / span)), j1: Math.min(n - 1 + m, Math.floor(z1 / span)) };
  }
  function wishFor(view, w, h, dpr, pri0 = 0) {
    const mppDev = view.mpp / dpr, L = Math.min(MAXL, levelFor(S, mppDev, MAXL));
    const { span, i0, i1, j0, j1 } = range(L, view, w, h);
    const out = [];
    const n = 2 ** L;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out.push({ key: key(L, i, j), L, i, j, pri: pri0 + Math.hypot((i + 0.5) * span - view.x, (j + 0.5) * span - view.z) / span + (i < 0 || j < 0 || i >= n || j >= n ? 4 : 0) });
    // the parent level too (it fills in while the sharp pieces come)
    if (L > 0) { const p = range(L - 1, view, w, h); for (let j = p.j0; j <= p.j1; j++) for (let i = p.i0; i <= p.i1; i++) out.push({ key: key(L - 1, i, j), L: L - 1, i, j, pri: pri0 - 100 + (i < 0 || j < 0 || i >= p.n || j >= p.n ? 50 : 0) }); }
    return { L, list: out };
  }
  function drawTiles(ctx, view, w, h, L) {
    const sx = x => (x - view.x) / view.mpp + w / 2, sy = z => (z - view.z) / view.mpp + h / 2;
    ctx.fillStyle = OUTSIDE; ctx.fillRect(0, 0, w, h);
    const { n, span, i0, i1, j0, j1 } = range(L, view, w, h);
    let missing = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = Math.floor(sx(i * span)), ay = Math.floor(sy(j * span)), bx = Math.ceil(sx((i + 1) * span)), by = Math.ceil(sy((j + 1) * span));
      let t = cache.get(key(L, i, j));
      if (t) { t.used = ++useN; ctx.drawImage(t.bmp, ax, ay, bx - ax, by - ay); continue; }
      if (i >= 0 && j >= 0 && i < n && j < n) missing++;
      // the nearest kept parent, its matching part stretched (soft, never empty)
      for (let l = L - 1; l >= 0; l--) {
        const d = L - l, pi = i >> d, pj = j >> d; t = cache.get(key(l, pi, pj));
        if (!t) continue;
        const f = TILE_PX / 2 ** d;
        ctx.drawImage(t.bmp, (i - (pi << d)) * f, (j - (pj << d)) * f, f, f, ax, ay, bx - ax, by - ay);
        t.used = ++useN;
        break;
      }
    }
    // past the realm's edge: veiled
    const ex0 = sx(0), ez0 = sy(0), ex1 = sx(S), ez1 = sy(S);
    ctx.fillStyle = 'rgba(61, 85, 96, 0.55)';
    if (ez0 > 0) ctx.fillRect(0, 0, w, ez0);
    if (ez1 < h) ctx.fillRect(0, ez1, w, h - ez1);
    ctx.fillRect(0, Math.max(0, ez0), Math.max(0, ex0), Math.min(h, ez1) - Math.max(0, ez0));
    if (ex1 < w) ctx.fillRect(ex1, Math.max(0, ez0), w - ex1, Math.min(h, ez1) - Math.max(0, ez0));
    // the realm's edge as a thin line
    ctx.strokeStyle = 'rgba(246, 239, 220, 0.5)'; ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(sx(0)) + 0.5, Math.round(sy(0)) + 0.5, Math.round(S / view.mpp), Math.round(S / view.mpp));
    return missing;
  }
  function drawSign(ctx, kind, x, y, r = 6) {
    const water = kind === 'harbour' || kind === 'waterfall';
    ctx.fillStyle = water ? '#e6f3fa' : PAPER; ctx.strokeStyle = water ? '#174a72' : INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.lineWidth = 1.3;
    if (kind === 'harbour') { ctx.moveTo(x, y - 3.5); ctx.lineTo(x, y + 3); ctx.moveTo(x - 3, y + 1); ctx.quadraticCurveTo(x, y + 4.5, x + 3, y + 1); ctx.moveTo(x - 2, y - 2); ctx.lineTo(x + 2, y - 2); }
    else if (kind === 'summit' || kind === 'volcano') { ctx.moveTo(x - 3.6, y + 2.6); ctx.lineTo(x, y - 3.2); ctx.lineTo(x + 3.6, y + 2.6); ctx.closePath(); if (kind === 'volcano') { ctx.fillStyle = '#c0603e'; ctx.fill(); } }
    else if (kind === 'waterfall') { ctx.moveTo(x - 2, y - 3); ctx.lineTo(x - 2, y + 2); ctx.moveTo(x + 1, y - 3); ctx.lineTo(x + 1, y + 3); }
    else if (kind === 'pass') { ctx.moveTo(x - 3.6, y + 2); ctx.lineTo(x - 1, y - 2.5); ctx.lineTo(x, y); ctx.lineTo(x + 1, y - 2.5); ctx.lineTo(x + 3.6, y + 2); }
    else if (kind === 'town') { ctx.moveTo(x - 3.4, y + 2.8); ctx.lineTo(x - 3.4, y - 0.6); ctx.lineTo(x, y - 3.6); ctx.lineTo(x + 3.4, y - 0.6); ctx.lineTo(x + 3.4, y + 2.8); ctx.closePath(); ctx.fillStyle = '#c4693e'; ctx.fill(); }
    else if (kind === 'oasis') { ctx.moveTo(x, y + 3); ctx.lineTo(x, y - 1.5); ctx.moveTo(x - 3, y - 1); ctx.quadraticCurveTo(x, y - 4, x + 3, y - 1); }
    else { ctx.arc(x, y, 1.8, 0, Math.PI * 2); }
    ctx.stroke();
  }
  function drawLabels(ctx, view, w, h, { cap = Infinity, scale = 1, inside = false, keepOff = null } = {}) {
    const { labels, markers } = labelsFor(view.mpp, scale);
    const sx = x => (x - view.x) / view.mpp + w / 2, sy = z => (z - view.z) / view.mpp + h / 2;
    const s = 2 ** (bucketOf(view.mpp) / 4) / view.mpp;           // placed at the bucket's zoom, drawn at this one
    for (const m of markers) { const x = sx(m.x), y = sy(m.z); if (x > -10 && y > -10 && x < w + 10 && y < h + 10) drawSign(ctx, m.kind, x, y); }
    // the most important names in view, at most `cap` (a small map shows only a few)
    let shown = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const inView = labels.filter(l => {
      const x = sx(l.x), y = sy(l.z), r = Math.max(l.w, l.h) / 2 * s;
      // a small map shows only names wholly on it (none cut by its edge), off its own signs (keepOff: [x0, y0, x1, y1])
      const hw = (Math.abs(Math.cos(l.ang)) * l.w + Math.abs(Math.sin(l.ang)) * l.h) / 2, hh = (Math.abs(Math.sin(l.ang)) * l.w + Math.abs(Math.cos(l.ang)) * l.h) / 2;
      // off the page's own buttons over the map (keepOff: [[x0, y0, x1, y1]…])
      if (keepOff && keepOff.some(k => x + hw > k[0] && x - hw < k[2] && y + hh > k[1] && y - hh < k[3])) return false;
      if (inside) return !(x - hw < 3 || y - hh < 3 || x + hw > w - 3 || y + hh > h - 3);
      return x > -r && y > -r && x < w + r && y < h + r;
    });
    for (const l of inView) {
      if (shown >= cap) break;
      const st = STYLES[l.style]; setFont(ctx, st);
      const t = textOf(l.text, st), x = sx(l.x), y = sy(l.z);
      ctx.save(); ctx.translate(x, y); if (l.ang) ctx.rotate(l.ang); if (l.fs !== 1) ctx.scale(l.fs, l.fs);
      ctx.strokeStyle = st.halo; ctx.lineWidth = st.haloW; ctx.strokeText(t, 0, 0);
      ctx.fillStyle = st.ink; ctx.fillText(t, 0, 0);
      ctx.restore();
      shown++;
    }
    if (hasSpacing) ctx.letterSpacing = '0px';
    return shown;
  }
  function drawYou(ctx, view, w, h, scale = 1) {
    const p = you(); if (!p) return;
    const x = (p.x - view.x) / view.mpp + w / 2, y = (p.z - view.z) / view.mpp + h / 2;
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.yaw); ctx.scale(scale, scale);
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-7.5, 8); ctx.closePath();
    ctx.fillStyle = '#e2b35a'; ctx.strokeStyle = PAPER; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fill();
    ctx.strokeStyle = '#6b4a1c'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
  // ------------------------------------------------------------------ W3 / S3: roads, trails, bridges, houses
  // Lines of constant screen width over the pieces: each class's lines kept as one Path2D in world metres per zoom
  // step (simplified to about half a pixel), drawn with the canvas scaled to the view — panning only redraws them.
  const NET = realm.net || { roads: [], trails: [], bridges: [], towns: [] };
  const netPaths = new Map();
  function simplify(p, tol) {
    // Douglas–Peucker on [x, z, y, flag]* (iterative)
    const n = p.length / 4; if (n < 3) return [0, n - 1];
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
    while (st.length) { const [a, b] = st.pop(); const ax = p[a * 4], az = p[a * 4 + 1], dx = p[b * 4] - ax, dz = p[b * 4 + 1] - az, L = Math.hypot(dx, dz) || 1; let md = -1, mi = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i * 4] - ax) * dz - (p[i * 4 + 1] - az) * dx) / L; if (d > md) { md = d; mi = i; } }
      if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(i); return out;
  }
  function pathsAt(mpp) {
    const lv = Math.max(-2, Math.min(8, Math.round(Math.log2(mpp)))); let P = netPaths.get(lv);
    if (P) return P;
    P = {}; const tol = 2 ** lv * 0.5;
    for (const r of [...NET.roads, ...NET.trails]) {
      const g = P[r.tier] ||= new Path2D(), keep = simplify(r.pts, tol);
      keep.forEach((i, k) => (k ? g.lineTo(r.pts[i * 4], r.pts[i * 4 + 1]) : g.moveTo(r.pts[i * 4], r.pts[i * 4 + 1])));
    }
    P.bridge = new Path2D(); for (const b of NET.bridges) { P.bridge.moveTo(b.spec.a[0], b.spec.a[1]); P.bridge.lineTo(b.spec.b[0], b.spec.b[1]); }
    netPaths.set(lv, P); return P;
  }
  // screen widths (px): the casing round a road, its fill; classes fade in as the zoom closes
  const ROAD_PX = { highway: [3.6, '#f6e7c4'], road: [2.8, '#f3e2bd'], track: [1.9, '#efdcb6'] };
  let houses = null;
  // H5: a player road's casing and fill by its surface (meta.surface)
  const EDIT_ROAD_COLOURS = { worked: ['#6e4a2a', '#d2ad78'], dirt: ['#6e4a2a', '#c89a63'], gravel: ['#5f5a50', '#cfc8b8'], paved: ['#3c4046', '#7d848c'] };
  // H4: the player's edits (js/groundedits.js) over the land: roads as worked-earth bands (their real width, at least
  // ~2 px), pads as filled rectangles, both with a darker edge — the pieces themselves show the cut and fill shading
  function drawEdits(ctx, view, w, h, dpr, small) {
    const E = realm.edits; if (!E || !E.count) return;
    const mpp = view.mpp;
    ctx.save();
    ctx.setTransform(dpr / mpp, 0, 0, dpr / mpp, dpr * (w / 2 - view.x / mpp), dpr * (h / 2 - view.z / mpp));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const r of E.list()) {
      if (r.kind === 'clear') continue;                   // H12: a clear patch is not drawn (it moves no ground)
      if (r.kind === 'road') {
        const P = new Path2D(); for (let i = 0; i < r.pts.length; i += 3) (i ? P.lineTo(r.pts[i], r.pts[i + 1]) : P.moveTo(r.pts[i], r.pts[i + 1]));
        const wd = Math.max(r.w, (small ? 1.6 : 2.2) * mpp);
        // H5: coloured by the surface the game laid (dirt / gravel / paved), worked earth without one
        const [edge, fill] = EDIT_ROAD_COLOURS[r.meta?.surface] || EDIT_ROAD_COLOURS.worked;
        ctx.strokeStyle = edge; ctx.lineWidth = wd + 1.4 * mpp; ctx.stroke(P);
        ctx.strokeStyle = fill; ctx.lineWidth = wd; ctx.stroke(P);
      } else {
        ctx.save(); ctx.translate(r.x, r.z); ctx.rotate(r.yaw);
        const pw = Math.max(r.w, 3 * mpp), pd = Math.max(r.d, 3 * mpp);
        ctx.fillStyle = '#d2ad78'; ctx.fillRect(-pw / 2, -pd / 2, pw, pd);
        ctx.strokeStyle = '#6e4a2a'; ctx.lineWidth = 1.2 * mpp; ctx.strokeRect(-pw / 2, -pd / 2, pw, pd);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function drawNet(ctx, view, w, h, dpr, small = false) {
    drawEdits(ctx, view, w, h, dpr, small);
    if (!NET.roads.length && !NET.trails.length) return;
    const mpp = view.mpp, P = pathsAt(mpp);
    ctx.save();
    ctx.setTransform(dpr / mpp, 0, 0, dpr / mpp, dpr * (w / 2 - view.x / mpp), dpr * (h / 2 - view.z / mpp));
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const k = small ? 0.75 : 1, far = Math.min(1, Math.max(0.55, 1.25 - Math.log2(Math.max(1, mpp)) / 8));
    // trails first (under the roads): a dashed earth-brown line, footpaths only close in
    if (mpp < 24 && P.trail) { ctx.setLineDash([5 * mpp, 3.5 * mpp]); ctx.strokeStyle = 'rgba(122, 84, 52, 0.85)'; ctx.lineWidth = 1.4 * k * mpp; ctx.stroke(P.trail); }
    if (mpp < 9 && P.footpath) { ctx.setLineDash([2.5 * mpp, 3 * mpp]); ctx.strokeStyle = 'rgba(122, 84, 52, 0.7)'; ctx.lineWidth = 1.1 * k * mpp; ctx.stroke(P.footpath); }
    ctx.setLineDash([]);
    const tiers = ['track', 'road', 'highway'].filter(t => P[t] && (t !== 'track' || mpp < 45));
    for (const t of tiers) { ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = (ROAD_PX[t][0] * far + 1.6) * k * mpp; ctx.stroke(P[t]); }
    for (const t of tiers) { ctx.strokeStyle = ROAD_PX[t][1]; ctx.lineWidth = ROAD_PX[t][0] * far * k * mpp; ctx.stroke(P[t]); }
    // bridges: the deck as a dark band with pale ends (close in)
    if (mpp < 12 && P.bridge) { ctx.strokeStyle = '#5b4632'; ctx.lineWidth = 4.2 * mpp; ctx.lineCap = 'butt'; ctx.stroke(P.bridge); ctx.strokeStyle = '#d9c7a4'; ctx.lineWidth = 2.4 * mpp; ctx.stroke(P.bridge); }
    // the towns' houses from above (close in): their footprints in roof colours
    if (houses && mpp < 3.2) {
      ctx.lineWidth = 0.8 * mpp; ctx.strokeStyle = '#5a3c26';
      const x0 = view.x - w / 2 * mpp - 20, x1 = view.x + w / 2 * mpp + 20, z0 = view.z - h / 2 * mpp - 20, z1 = view.z + h / 2 * mpp + 20;
      for (const hs of houses) {
        if (hs.x < x0 || hs.x > x1 || hs.z < z0 || hs.z > z1) continue;
        ctx.save(); ctx.translate(hs.x, hs.z); ctx.rotate(-hs.yaw);
        ctx.fillStyle = hs.roof; ctx.fillRect(-hs.w / 2, -hs.d / 2, hs.w, hs.d); ctx.strokeRect(-hs.w / 2, -hs.d / 2, hs.w, hs.d);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  const overlay = { fn: null, on: false, label: 'Layer' };
  /** The whole picture of one view into a canvas sized w × h CSS pixels at dpr. */
  /** H0: a realm made with zones (rings by distance from the middle) shows them on the full map: a dashed circle at
   *  each ring's outer edge, its name and distance on the circle's top (soft ink on a pale halo, no black). */
  function drawRings(ctx, view, w, h) {
    const Z = realm.L.zones, cxp = (Z.center[0] - view.x) / view.mpp + w / 2, czp = (Z.center[1] - view.z) / view.mpp + h / 2;
    ctx.save();
    ctx.font = `600 ${Math.round(12 * fontScale())}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const z of Z.list) {
      if (z.to === null) continue;
      const r = z.to / view.mpp;
      ctx.setLineDash([9, 6]); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(246, 239, 220, 0.75)';
      ctx.beginPath(); ctx.arc(cxp, czp, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(92, 58, 40, 0.9)'; ctx.stroke();
      ctx.setLineDash([]);
      const t = `${z.id.charAt(0).toUpperCase() + z.id.slice(1)} · ${(z.to / 1000).toFixed(1)} km`;
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(246, 239, 220, 0.9)'; ctx.strokeText(t, cxp, czp - r - 4);
      ctx.fillStyle = '#5c3a28'; ctx.fillText(t, cxp, czp - r - 4);
    }
    ctx.restore();
  }
  function drawView(ctx, view, w, h, dpr, opts = {}) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const L = Math.min(MAXL, levelFor(S, view.mpp / dpr, MAXL));
    let missing = 0;
    if (opts.image) {
      // another picture of the whole realm under the same names (the panel's "Lands by kind")
      ctx.fillStyle = OUTSIDE; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(opts.image, (0 - view.x) / view.mpp + w / 2, (0 - view.z) / view.mpp + h / 2, S / view.mpp, S / view.mpp);
    } else missing = drawTiles(ctx, view, w, h, L);
    if (opts.net !== false) drawNet(ctx, view, w, h, dpr, !!opts.inside);
    if (overlay.fn && overlay.on && opts.overlay !== false) { ctx.save(); overlay.fn(ctx, view, w, h); ctx.restore(); }
    if (realm.L.zones && opts.rings !== false && !opts.inside) drawRings(ctx, view, w, h);
    const names = opts.names === false ? 0 : drawLabels(ctx, view, w, h, opts);
    if (opts.you !== false) drawYou(ctx, view, w, h, opts.youScale || 1);
    return { missing, names };
  }

  // ------------------------------------------------------------------ the full-screen map
  const el = document.createElement('div');
  el.className = 'rk-fullmap'; el.hidden = true;
  el.innerHTML = `<canvas aria-label="Map of the realm"></canvas>
    <div class="rk-fm-north" aria-hidden="true">N</div>
    <div class="rk-fm-region" hidden></div>
    <div class="rk-fm-tools" role="toolbar" aria-label="Map">
      <button type="button" data-fm="world">World</button><button type="button" data-fm="region">Region</button><button type="button" data-fm="me">Find me</button><button type="button" data-fm="overlay" hidden aria-pressed="false"></button>
      <button type="button" data-fm="out" aria-label="Zoom out">−</button><button type="button" data-fm="in" aria-label="Zoom in">+</button><button type="button" data-fm="close" class="rk-fm-close" aria-label="Close the map">✕ Close</button>
    </div>
    <div class="rk-fm-scale" aria-hidden="true"><i></i><span></span></div>
    <div class="rk-fm-card" hidden><div class="rk-fm-card-t"><b></b><span></span></div><div class="rk-fm-card-b">${travel ? '<button type="button" data-go="fly">Fly here</button><button type="button" data-go="walk">Walk here</button>' : ''}<button type="button" data-go="close" aria-label="Close">✕</button></div></div>`;
  host.appendChild(el);
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const card = el.querySelector('.rk-fm-card'), regionChip = el.querySelector('.rk-fm-region');
  const scaleBar = el.querySelector('.rk-fm-scale'), tools = el.querySelector('.rk-fm-tools'), north = el.querySelector('.rk-fm-north');
  const view = { x: S / 2, z: S / 2, mpp: 40 };
  let open = false, dirty = true, cw = 0, ch = 0, dpr = 1, openT0 = 0, sharpPending = false, cardAt = null;
  const fitMpp = () => S * 1.08 / Math.min(cw || innerWidth, (ch || innerHeight) - (coarse ? 120 : 90));
  const MIN_MPP = 0.5;
  const fontScale = () => (cw < 520 ? 0.86 : 1);           // a phone: names a little smaller, so the lands' names fit
  const clampView = () => {
    view.mpp = Math.max(MIN_MPP, Math.min(fitMpp() * 1.6, view.mpp));
    view.x = Math.max(-S * 0.15, Math.min(S * 1.15, view.x)); view.z = Math.max(-S * 0.15, Math.min(S * 1.15, view.z));
  };
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, dprCap);
    cw = el.clientWidth || innerWidth; ch = el.clientHeight || innerHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); dirty = true;
  }
  addEventListener('resize', () => { if (open) resize(); });
  function zoomAt(f, px, py) {
    const before = [view.x + (px - cw / 2) * view.mpp, view.z + (py - ch / 2) * view.mpp];
    view.mpp *= f; clampView();
    view.x = before[0] - (px - cw / 2) * view.mpp; view.z = before[1] - (py - ch / 2) * view.mpp; clampView(); dirty = true;
  }
  function draw() {
    const t0 = performance.now();
    const wl = wishFor(view, cw, ch, dpr);
    want = wl.list.sort((a, b) => a.pri - b.pri);
    pump(pool.workers.length, true);
    // names keep out from under the header bar, the tools and the scale (they would be cut)
    const er = el.getBoundingClientRect(), off = [[0, 0, cw, coarse || cw < 640 ? 60 : 58]];
    for (const q of [tools, scaleBar, north, regionChip, card]) { const b = q.getBoundingClientRect(); if (b.width) off.push([b.left - er.left - 4, b.top - er.top - 4, b.right - er.left + 4, b.bottom - er.top + 4]); }
    const r = drawView(ctx, view, cw, ch, dpr, { scale: fontScale(), keepOff: off });
    // the scale bar: a round distance about 110 pixels long
    const m = 110 * view.mpp, p10 = 10 ** Math.floor(Math.log10(m)), nice = [1, 2, 5, 10].map(k => k * p10).filter(v => v <= m).pop() || p10;
    scaleBar.querySelector('i').style.width = (nice / view.mpp) + 'px';
    scaleBar.querySelector('span').textContent = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
    const ms = performance.now() - t0;
    stats.drawMs = +ms.toFixed(1); stats.drawMax = Math.max(stats.drawMax, +ms.toFixed(1));
    if (!stats.openMs && openT0) stats.openMs = +(performance.now() - openT0).toFixed(1);
    if (sharpPending && !r.missing && !pending.size) { sharpPending = false; stats.sharpMs = Math.round(performance.now() - openT0); }
    dirty = false;
  }
  const api = {
    get isOpen() { return open; }, view,
    open(at = {}) {
      openT0 = performance.now(); stats.openMs = 0; stats.sharpMs = 0; sharpPending = true;
      el.hidden = false; open = true; resize(); mini.hidden = true;
      // the first time: the whole realm; after that the last view, moved to you if you are off it
      const p = you();
      if (!api.opened) { view.mpp = fitMpp(); view.x = S / 2; view.z = S / 2; }
      else if (p && (Math.abs(p.x - view.x) > cw * view.mpp * 0.45 || Math.abs(p.z - view.z) > ch * view.mpp * 0.45)) { view.x = p.x; view.z = p.z; }
      if (at.x !== undefined) { view.x = at.x; view.z = at.z; }
      if (at.mpp) view.mpp = at.mpp;
      api.opened = true; clampView(); hideCard(); regionChip.hidden = true; draw();
    },
    close() { open = false; el.hidden = true; hideCard(); want = []; mini.hidden = !miniOn; miniDirty = true; },
    world() { view.mpp = fitMpp(); view.x = S / 2; view.z = S / 2; regionChip.hidden = true; dirty = true; sharpPending = true; openT0 = performance.now(); },
    /** Show this spot at this zoom (tools, other games): { x, z, mpp }. */
    go(v) { Object.assign(view, v); clampView(); regionChip.hidden = true; hideCard(); dirty = true; sharpPending = true; openT0 = performance.now(); stats.openMs = 0; stats.sharpMs = 0; },
    showCard(x, z) { showCard(x, z); },
    me() { const p = you(); if (p) { view.x = p.x; view.z = p.z; view.mpp = Math.min(view.mpp, 12); clampView(); dirty = true; } },
    /** Frame the land under the middle of the map (or at x, z): the region map. */
    region(x = view.x, z = view.z) {
      const land = landAt(x, z); if (!land) return;
      const seeds = (land.regions || []).map(id => realm.L.seeds[id]).filter(Boolean), st = realm.L.step || 5000;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const s of seeds) { x0 = Math.min(x0, s.x - st * 0.6); z0 = Math.min(z0, s.z - st * 0.6); x1 = Math.max(x1, s.x + st * 0.6); z1 = Math.max(z1, s.z + st * 0.6); }
      x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(S, x1); z1 = Math.min(S, z1);
      // a big land: the part of it round this spot, at most ~11 km across (a region, not the world again)
      const R = Math.min(5500, S / 5);
      if (x1 - x0 > 2 * R) { const c = Math.max(x0 + R, Math.min(x1 - R, x)); x0 = c - R; x1 = c + R; }
      if (z1 - z0 > 2 * R) { const c = Math.max(z0 + R, Math.min(z1 - R, z)); z0 = c - R; z1 = c + R; }
      view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2;
      view.mpp = Math.max((x1 - x0) / (cw - 40), (z1 - z0) / (ch - (coarse ? 160 : 130))) * 1.05; clampView();
      regionChip.hidden = false; regionChip.innerHTML = `<b>${land.name || land.about}</b><span>${land.about} · ${land.size} km²</span>`;
      dirty = true; sharpPending = true; openT0 = performance.now();
    },
    update(dt, inp) {
      if (!open) return;
      // keys / controller: the left stick or W A S D pans (W is north), the right stick zooms
      if (inp) {
        const [mx, my] = inp.move;
        if (mx || my) { view.x += mx * 520 * dt * view.mpp; view.z -= my * 520 * dt * view.mpp; clampView(); dirty = true; }
        if (inp.look && Math.abs(inp.look[1]) > 0.5 && padActive()) zoomAt(Math.pow(1.0035, inp.look[1]), cw / 2, ch / 2);
      }
      readPad(dt);
      if (keyZoom) zoomAt(Math.pow(keyZoom > 0 ? 0.25 : 4, dt), cw / 2, ch / 2);
      ctlSync();
      if (dirty) draw();
    },
    stats,
  };
  // (the camera follows the map's middle, so leaving with 1 flies from there)
  let ctlSync = () => {};
  api.follow = f => { ctlSync = () => f(view); };

  function landAt(x, z) {
    const seeds = realm.L?.seeds || []; let best = null, bd = Infinity;
    for (const s of seeds) { if (!s.inside || s.sea) continue; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
    return best && realm.features.find(f => f.kind === 'land' && f.regions?.includes(best.id));
  }
  // ---- tap: a card with the place and Fly here / Walk here; double tap walks there (as the panel's map)
  function nameAt(x, z) {
    const { labels, markers } = labelsFor(view.mpp, fontScale());
    let best = null, bd = 26 * view.mpp;
    for (const m of markers) { const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = realm.features.find(f => f.id === m.id); } }
    if (!best) for (const l of labels) { if (l.kind === 'land') continue; const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = realm.features.find(f => f.id === l.id); } }
    return best;
  }
  function showCard(x, z) {
    const f = nameAt(x, z), land = landAt(x, z), p = you();
    const far = p ? Math.hypot(p.x - x, p.z - z) : 0;
    card.querySelector('b').textContent = f?.name || land?.name || 'Here';
    const h = Math.round(realm.heightAt(x, z, 8)), wet = realm.waterAt(x, z);
    card.querySelector('span').textContent = [f ? f.about : land?.about, wet !== null && wet > realm.heightAt(x, z, 4) ? 'water' : `${Math.max(0, h)} m up`, far > 50 ? (far >= 1000 ? `${(far / 1000).toFixed(1)} km away` : `${Math.round(far)} m away`) : 'you are here'].filter(Boolean).join(' · ');
    card.hidden = false; cardAt = [x, z]; dirty = true;
    card.querySelector(travel ? '[data-go="fly"]' : '[data-go="close"]').focus({ preventScroll: true });
  }
  function hideCard() { card.hidden = true; cardAt = null; }
  card.addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    const go = b.dataset.go, at = cardAt; hideCard(); dirty = true;
    if (go !== 'close' && at) onGo(go, at[0], at[1]);
  });
  el.querySelector('.rk-fm-tools').addEventListener('click', e => {
    const b = e.target.closest('[data-fm]'); if (!b) return; b.blur();
    const k = b.dataset.fm;
    if (k === 'close') { onClose(); dirty = true; return; }   // owner 12-11: a click / tap way out (Esc and B were the only ones)
    if (k === 'overlay') { overlay.on = !overlay.on; b.classList.toggle('on', overlay.on); b.setAttribute('aria-pressed', overlay.on); dirty = true; miniDirty = true; return; }
    if (k === 'world') api.world(); else if (k === 'region') api.region(); else if (k === 'me') api.me();
    else zoomAt(k === 'in' ? 0.5 : 2, cw / 2, ch / 2);
  });
  // ---- pointers: drag pans, two fingers pinch, the wheel zooms at the pointer
  const ptr = new Map(); let downAt = null, moved = 0, lastTap = 0, pinch0 = null;
  cv.addEventListener('pointerdown', e => {
    ptr.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch { /* gone */ }
    if (ptr.size === 1) { downAt = [e.clientX, e.clientY, performance.now()]; moved = 0; }
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mpp: view.mpp }; moved = 99; }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); view.x -= dx * view.mpp; view.z -= dy * view.mpp; clampView(); dirty = true; }
    else if (ptr.size === 2 && pinch0) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      // the pair's middle moved: pan by half of this finger's move; then zoom at the middle
      view.x -= dx / 2 * view.mpp; view.z -= dy / 2 * view.mpp;
      const r = el.getBoundingClientRect();
      zoomAt(pinch0.mpp * pinch0.d / Math.max(10, d) / view.mpp, mx - r.left, my - r.top);
    }
  });
  const up = e => {
    if (!ptr.has(e.pointerId)) return;
    ptr.delete(e.pointerId); if (ptr.size < 2) pinch0 = null;
    if (ptr.size || !downAt) return;
    if (moved < 8 && performance.now() - downAt[2] < 500) {
      const r = el.getBoundingClientRect(), x = view.x + (e.clientX - r.left - cw / 2) * view.mpp, z = view.z + (e.clientY - r.top - ch / 2) * view.mpp;
      const now = performance.now();
      if (travel && now - lastTap < 350 && x > 0 && z > 0 && x < S && z < S) { hideCard(); onGo('walk', x, z); lastTap = 0; }
      else { if (x > 0 && z > 0 && x < S && z < S) showCard(x, z); else hideCard(); lastTap = now; }
    }
    downAt = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); pinch0 = null; downAt = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.pow(1.0018, Math.max(-300, Math.min(300, e.deltaY))), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  // ---- keys while open: + / − (or E / Q) zoom, Enter shows the card for the middle, Esc closes the card, then the map
  let keyZoom = 0;
  addEventListener('keydown', e => {
    if (!open || /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '')) return;
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'KeyE') keyZoom = 1;
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'KeyQ') keyZoom = -1;
    else if (e.code === 'Enter' && card.hidden) { showCard(view.x, view.z); e.preventDefault(); }
    else if (e.code === 'Escape') { if (!card.hidden) hideCard(); else onClose(); dirty = true; }
  });
  addEventListener('keyup', e => { if (['Equal', 'NumpadAdd', 'KeyE', 'Minus', 'NumpadSubtract', 'KeyQ'].includes(e.code)) keyZoom = 0; });
  // ---- controller: A the card for the middle (then A presses the lit button, left / right picks), B back, LB / RB zoom
  let padPrev = [], padUsed = 0;
  const padActive = () => performance.now() - padUsed < 4000;
  function readPad(dt) {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!p) return;
    const b = k => !!p.buttons[k]?.pressed, edge = k => b(k) && !padPrev[k];
    if (p.buttons.some(x => x.pressed) || p.axes.some(a => Math.abs(a) > 0.3)) padUsed = performance.now();
    if (!card.hidden) {
      const btns = [...card.querySelectorAll('button')], cur = btns.indexOf(document.activeElement);
      if (edge(15) || edge(14)) btns[(Math.max(0, cur) + (edge(15) ? 1 : btns.length - 1)) % btns.length].focus({ preventScroll: true });
      if (edge(0)) (btns[cur] || btns[0]).click();
      if (edge(1)) hideCard();
    } else {
      if (edge(0)) showCard(view.x, view.z);
      if (edge(1)) onClose();
    }
    if (b(4)) zoomAt(Math.pow(4, dt), cw / 2, ch / 2);
    if (b(5)) zoomAt(Math.pow(0.25, dt), cw / 2, ch / 2);
    if (b(4) || b(5)) dirty = true;
    padPrev = p.buttons.map(x => x.pressed);
  }

  // ------------------------------------------------------------------ the minimap (north up)
  const mini = document.createElement('button');
  mini.type = 'button'; mini.className = 'rk-mini'; mini.setAttribute('aria-label', 'Minimap: open the map');
  mini.innerHTML = '<canvas></canvas><span class="rk-mini-n" aria-hidden="true">N</span>';
  host.appendChild(mini);
  const mcv = mini.querySelector('canvas'), mc = mcv.getContext('2d');
  let miniOn = true, miniDirty = true, miniView = { x: 0, z: 0, mpp: 8 }, miniLast = '', miniFrame = 0;
  mini.addEventListener('click', () => onGo('map'));
  const miniApi = {
    get on() { return miniOn; },
    set on(v) { miniOn = !!v; mini.hidden = !miniOn; miniDirty = true; },
    /** Each frame of the 3D views: follows you; redrawn when you moved a pixel or a piece arrived. */
    update(mode, alt = 0) {
      if (!miniOn || open) return;
      if (++miniFrame % 2) return;
      const p = you(); if (!p) return;
      const w = mini.clientWidth || 150, d = Math.min(devicePixelRatio || 1, dprCap);
      if (mcv.width !== Math.round(w * d)) { mcv.width = mcv.height = Math.round(w * d); miniDirty = true; }
      // walking: ~1.2 km across; driving a little more; flying grows with the height above the ground
      const mpp = mode === 'walk' ? 8 : mode === 'drive' ? 12 : Math.max(10, Math.min(90, alt / 30));
      const k = `${Math.round(p.x / mpp)},${Math.round(p.z / mpp)},${Math.round(p.yaw * 20)},${mpp.toFixed(1)}`;
      if (k === miniLast && !miniDirty) return;
      miniLast = k; miniDirty = false;
      miniView = { x: p.x, z: p.z, mpp };
      const wl = wishFor(miniView, w, w, d, 1000);
      want = wl.list.sort((a, b) => a.pri - b.pri);
      pump(2, true);                  // ahead of trees and grass (a piece at a time: the ground still comes first)
      drawView(mc, miniView, w, w, d, { cap: 3, scale: 0.78, inside: true, keepOff: [[w / 2 - 14, 0, w / 2 + 14, 20]], youScale: 0.9 });
    },
    el: mini,
  };

  return {
    full: api, mini: miniApi, stats, items,
    /** W3 / S3: the towns' house footprints (js/towns3d.js stand-ins) drawn from above close in. */
    setHouses(list) { houses = list; dirty = true; miniDirty = true; },
    /** W5: a layer over the land (fn(ctx, view, w, h)), switched by a button on the full map. */
    setOverlay(fn, label = 'Weather') { overlay.fn = fn; overlay.label = label; const b = el.querySelector('[data-fm="overlay"]'); b.hidden = !fn; b.textContent = label; dirty = true; },
    get overlayOn() { return overlay.on; },
    set overlayOn(v) { overlay.on = !!v; const b = el.querySelector('[data-fm="overlay"]'); b.classList.toggle('on', overlay.on); b.setAttribute('aria-pressed', overlay.on); dirty = true; miniDirty = true; },
    /** Draw again (the overlay changed). */
    refresh() { dirty = true; miniDirty = true; },
    /** H4: the ground changed in [x0, z0, x1, z1] (a player edit): every kept piece over it is drawn again by the
     *  workers when it is next shown (the old picture stands in meanwhile). → how many pieces. */
    refreshArea(r) {
      let n = 0;
      for (const [k, v] of cache) { const [L, i, j] = k.split('/').map(Number), t = tileRect(S, L, i, j); if (t.x0 <= r[2] && t.x0 + t.span >= r[0] && t.z0 <= r[3] && t.z0 + t.span >= r[1]) { v.stale = true; n++; } }
      for (const k of pending) { const [L, i, j] = k.split('/').map(Number), t = tileRect(S, L, i, j); if (t.x0 <= r[2] && t.x0 + t.span >= r[0] && t.z0 <= r[3] && t.z0 + t.span >= r[1]) staleP.add(k); }
      dirty = true; miniDirty = true;
      return n;
    },
    /** The same picture into another canvas (the panel's map): the whole realm, or a view. */
    drawInto(canvas, v = null, opts = {}) {
      const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, dprCap);
      if (!r.width || !r.height) return null;               // not on screen
      const w = r.width, h = r.height;
      if (canvas.width !== Math.round(w * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      const vw = v || { x: S / 2, z: S / 2, mpp: S / Math.min(w, h) };
      const wl = wishFor(vw, w, h, d);
      want = wl.list.sort((a, b) => a.pri - b.pri); pump(pool.workers.length, false);
      return drawView(canvas.getContext('2d'), vw, w, h, d, { scale: 0.82, inside: true, ...opts });
    },
    get busy() { return pending.size; },
    /** The far levels drawn ahead, a few at a time (the first open is then sharp at once). */
    prefetch(levels = 2) {
      const list = [];
      for (let L = 0; L <= Math.min(levels, MAXL); L++) { const n = 2 ** L, m = L === levels ? margin(n) : 0; for (let j = -m; j < n + m; j++) for (let i = -m; i < n + m; i++) list.push({ key: key(L, i, j), L, i, j, pri: L + (i < 0 || j < 0 || i >= n || j >= n ? 0.5 : 0) }); }
      list.sort((a, b) => a.pri - b.pri);
      const go = () => { if (open) return; const left = list.filter(t => !cache.has(t.key)); if (!left.length) return; if (!pending.size) { want = left; pump(1, false); } setTimeout(go, 250); };
      go();
    },
  };
}
