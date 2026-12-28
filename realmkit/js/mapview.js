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
//   H13 — map layers (js/maplayers.js; README "Map layers (H13)"):
//   maps.layers                                   the registry: add({ id, label, colour, shape, items, … }) / set / remove /
//                                                 show / toggle / hidden / setHidden / onChange / chips — pins, areas and
//                                                 lines on the full map and the corner map, a filter chip each (counts);
//                                                 built in: roads by surface ('roads.paved' · '.gravel' · '.dirt' · '.trail')
//   maps.pins.enable({ max, labelMax, list, onChange(list), actions(pin), onAction(id, pin) })   the player's own pins
//                                                 (Add pin on a place card, X on a controller; 8 shapes × 8 colours, a
//                                                 short label); the game saves the list it is handed
//   maps.setRoute({ layer, id } | { x, z, label } | null) / maps.route    a dashed line from you (Mark route on a card)
//   maps.full.slot                                an element inside the map's box for the game's own buttons (Go home…)
//   maps.full.screenOf(x, z) / hit(px, py) / plan / openItem(layer, id) / filters(on) / addPin(x, z) / focusItem
import { TILE_PX, tileRect, levelFor, maxLevelFor } from './maptile.js';
import { createLayers, createPins, planLayers, hitTest, drawUnder, drawOver, shapeSvg, toScreen, ROAD_SURFACE, ROAD_LAYERS, PIN_SHAPES, PIN_COLOURS, PIN_COLOUR_NAMES, PIN_SHAPE_NAMES } from './maplayers.js';
import { labelItems, placeLabels, STYLES } from './labels.js';
import { SMALL_REALM } from './layout.js';

const OUTSIDE = '#3d5560';          // past the realm's edge (a deep blue-grey: painter's rule, no black)
const INK = '#3e2c1c', PAPER = '#f6efdc';

export function createMaps({ realm, pool, host, coarse = false, quality = 'medium', you, onGo = () => {}, onClose = () => {}, lag = null, travel = true }) {
  const S = realm.size, MAXL = maxLevelFor(S);
  const dprCap = quality === 'low' ? 1.5 : 2;
  const stats = { openMs: 0, sharpMs: 0, drawMs: 0, drawMax: 0, placeMs: 0, placeMax: 0, tiles: 0, tileMs: 0, tileN: 0, roadsDrawn: 0, pinsDrawn: 0, miniPins: 0 };
  // H13: the layers (a game's pins, areas, lines) and the built-in roads by surface
  const layers = createLayers();
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const km = m => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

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
  // H13: roads by surface as built-in layers (a chip each, the length as its count): the realm's generated roads by their
  // class's surface (ROAD_SURFACE) and a game's laid roads by meta.surface, together
  const netLen = { paved: 0, gravel: 0, dirt: 0, trail: 0 };
  for (const r of [...NET.roads, ...NET.trails]) {
    const sf = ROAD_SURFACE[r.tier] || 'dirt'; let L = 0;
    for (let i = 4; i < r.pts.length; i += 4) L += Math.hypot(r.pts[i] - r.pts[i - 4], r.pts[i + 1] - r.pts[i - 3]);
    netLen[sf] = (netLen[sf] || 0) + L;
  }
  function editLen(sf) {
    let L = 0;
    for (const r of realm.edits?.list?.() || []) {
      if (r.kind !== 'road' || (r.meta?.surface || 'dirt') !== sf) continue;
      for (let i = 3; i < r.pts.length; i += 3) L += Math.hypot(r.pts[i] - r.pts[i - 3], r.pts[i + 1] - r.pts[i - 2]);
    }
    return L;
  }
  for (const R of ROAD_LAYERS) layers.add({ id: R.id, label: R.label, colour: R.colour, shape: 'road', group: 'Roads', order: 1000 + ROAD_LAYERS.indexOf(R), items: [], mini: true, roads: R.surface, count: () => km((netLen[R.surface] || 0) + (R.surface === 'trail' ? 0 : editLen(R.surface))) });
  const surfaceOn = sf => layers.visible(ROAD_LAYERS.find(R => R.surface === sf)?.id || 'roads.dirt');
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
        // H5: coloured by the surface the game laid (dirt / gravel / paved), worked earth without one; H13: its chip
        if (!surfaceOn(r.meta?.surface || 'dirt')) continue;
        stats.roadsDrawn++;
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
    const trails = surfaceOn('trail'); if (trails && P.trail) stats.roadsDrawn++;
    if (mpp < 24 && P.trail && trails) { ctx.setLineDash([5 * mpp, 3.5 * mpp]); ctx.strokeStyle = 'rgba(122, 84, 52, 0.85)'; ctx.lineWidth = 1.4 * k * mpp; ctx.stroke(P.trail); }
    if (mpp < 9 && P.footpath && trails) { ctx.setLineDash([2.5 * mpp, 3 * mpp]); ctx.strokeStyle = 'rgba(122, 84, 52, 0.7)'; ctx.lineWidth = 1.1 * k * mpp; ctx.stroke(P.footpath); }
    ctx.setLineDash([]);
    const tiers = ['track', 'road', 'highway'].filter(t => P[t] && (t !== 'track' || mpp < 45) && surfaceOn(ROAD_SURFACE[t]));
    stats.roadsDrawn += tiers.length;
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
      const t = `${z.label || z.id.charAt(0).toUpperCase() + z.id.slice(1)} · ${(z.to / 1000).toFixed(1)} km`;   // (a zone may carry its own `label`: Far Wilds names its rings)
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
    stats.roadsDrawn = 0;
    if (opts.net !== false) drawNet(ctx, view, w, h, dpr, !!opts.inside);
    if (overlay.fn && overlay.on && opts.overlay !== false) { ctx.save(); overlay.fn(ctx, view, w, h); ctx.restore(); }
    if (realm.L.zones && opts.rings !== false && !opts.inside) drawRings(ctx, view, w, h);
    // H13: the layers — areas, lines and the game's own drawings under the realm's names, the pins and their labels over
    // them (the names keep out of the pins' boxes)
    let plan = null;
    const mini = !!opts.mini;
    if (opts.layers !== false && layers.list().length) {
      const p = you();
      plan = planLayers(layers, view, w, h, { mini, you: p ? { x: p.x, z: p.z } : null, reserve: opts.keepOff, measure: measurePin, cap: opts.pinCap });
      for (const L of layers.list()) if (L.draw && L.visible !== false && !(mini && L.mini === false)) { ctx.save(); L.draw(ctx, view, w, h, mini); ctx.restore(); }
      drawUnder(ctx, plan, { mini });
      drawRoute(ctx, view, w, h, mini);
    }
    const names = opts.names === false ? 0 : drawLabels(ctx, view, w, h, plan ? { ...opts, keepOff: [...(opts.keepOff || []), ...plan.boxes] } : opts);
    if (plan) drawOver(ctx, plan, { mini, focus: opts.focus || null });
    if (opts.you !== false) drawYou(ctx, view, w, h, opts.youScale || 1);
    return { missing, names, plan };
  }
  // pin labels are measured once per text
  const pinWidths = new Map();
  function measurePin(t, f) { const k = f + '|' + t; let v = pinWidths.get(k); if (v === undefined) { mctx.font = f; if (hasSpacing) mctx.letterSpacing = '0px'; v = mctx.measureText(t).width; pinWidths.set(k, v); } return v; }
  // ---- the marked route: a dashed line from you to a spot or a layer's item (it follows a moving one)
  let route = null;
  function routeAt() {
    if (!route) return null;
    if (route.layer) { const it = layers.items(route.layer).find(i => i.id === route.id); return it ? { x: it.x, z: it.z, label: it.label || '' } : null; }
    return route;
  }
  function drawRoute(ctx, view, w, h, mini) {
    const t = routeAt(), p = you(); if (!t || !p) return;
    const [ax, ay] = toScreen(view, w, h, p.x, p.z), [bx, by] = toScreen(view, w, h, t.x, t.z);
    ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash(mini ? [6, 5] : [10, 7]);
    ctx.lineWidth = mini ? 3.5 : 5; ctx.strokeStyle = 'rgba(246, 239, 220, .9)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.lineWidth = mini ? 1.8 : 2.6; ctx.strokeStyle = '#d9822b'; ctx.stroke(); ctx.restore();
  }
  // the route's end on the corner map's rim when it is off it (lessons 67: where it is, always)
  layers.add({ id: '_route', chip: false, full: false, edge: true, order: -10, shape: 'flag', colour: '#d9822b', items: () => { const t = routeAt(); return t ? [{ id: 'route', x: t.x, z: t.z, label: t.label, noRoute: true }] : []; } });

  // ------------------------------------------------------------------ the full-screen map
  const el = document.createElement('div');
  el.className = 'rk-fullmap'; el.hidden = true;
  el.innerHTML = `<canvas aria-label="Map of the realm"></canvas>
    <div class="rk-fm-north" aria-hidden="true">N</div>
    <div class="rk-fm-cross" aria-hidden="true" hidden></div>
    <div class="rk-fm-region" hidden></div>
    <div class="rk-fm-game"></div>
    <div class="rk-fm-tools" role="toolbar" aria-label="Map">
      <button type="button" data-fm="world">World</button><button type="button" data-fm="region">Region</button><button type="button" data-fm="me">Find me</button><button type="button" data-fm="layers" aria-expanded="false">Filters</button><button type="button" data-fm="overlay" hidden aria-pressed="false"></button>
      <button type="button" data-fm="close" class="rk-fm-close" aria-label="Close the map">✕ Close</button>
    </div>
    <div class="rk-fm-zoom" role="group" aria-label="Zoom"><button type="button" data-fm="in" aria-label="Zoom in">+</button><button type="button" data-fm="out" aria-label="Zoom out">−</button></div>
    <div class="rk-fm-scale" aria-hidden="true"><i></i><span></span></div>
    <div class="rk-fm-layers" hidden role="group" aria-label="Filters"></div>
    <div class="rk-fm-card" hidden><div class="rk-fm-card-t"><b></b><span></span></div><ul class="rk-fm-card-l"></ul><div class="rk-fm-card-b"></div></div>
    <div class="rk-fm-edit" hidden role="group" aria-label="Pin"></div>`;
  host.appendChild(el);
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const card = el.querySelector('.rk-fm-card'), regionChip = el.querySelector('.rk-fm-region');
  const scaleBar = el.querySelector('.rk-fm-scale'), tools = el.querySelector('.rk-fm-tools'), north = el.querySelector('.rk-fm-north');
  const slot = el.querySelector('.rk-fm-game'), layersEl = el.querySelector('.rk-fm-layers'), editEl = el.querySelector('.rk-fm-edit'), cross = el.querySelector('.rk-fm-cross');
  const view = { x: S / 2, z: S / 2, mpp: 40 };
  let open = false, dirty = true, cw = 0, ch = 0, dpr = 1, openT0 = 0, sharpPending = false, cardAt = null, cardItem = null, lastPlan = null, focusHit = null;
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
  /** The page's boxes over the map (CSS px in the map's box): names and pin labels keep out from under them. */
  function uiBoxes() {
    const er = el.getBoundingClientRect(), off = [[0, 0, cw, coarse || cw < 640 ? 60 : 58]];
    for (const q of [tools, el.querySelector('.rk-fm-zoom'), scaleBar, north, regionChip, card, layersEl, editEl, ...slot.children]) { const b = q.getBoundingClientRect(); if (b.width && !q.hidden) off.push([b.left - er.left - 4, b.top - er.top - 4, b.right - er.left + 4, b.bottom - er.top + 4]); }
    return off;
  }
  function draw() {
    const t0 = performance.now();
    const wl = wishFor(view, cw, ch, dpr);
    want = wl.list.sort((a, b) => a.pri - b.pri);
    pump(pool.workers.length, true);
    // the controller's crosshair: the pin under it is ringed (the same spot A opens: lessons 69)
    const aim = padActive() && card.hidden && editEl.hidden && layersEl.hidden;
    cross.hidden = !aim;
    focusHit = aim && lastPlan ? hitTest(lastPlan, cw / 2, ch / 2, 18) : null;
    const r = drawView(ctx, view, cw, ch, dpr, { scale: fontScale(), keepOff: uiBoxes(), focus: focusHit?.item || null });
    lastPlan = r.plan;
    // the crosshair moved onto (or off) a pin since the last picture: once more with the ring on the right one
    let again = false;
    if (aim && lastPlan) { const h2 = hitTest(lastPlan, cw / 2, ch / 2, 18); if ((h2?.item || null) !== (focusHit?.item || null)) { focusHit = h2; again = true; } }
    stats.pinsDrawn = lastPlan ? lastPlan.pins.length : 0;
    // the scale bar: a round distance about 110 pixels long
    const m = 110 * view.mpp, p10 = 10 ** Math.floor(Math.log10(m)), nice = [1, 2, 5, 10].map(k => k * p10).filter(v => v <= m).pop() || p10;
    scaleBar.querySelector('i').style.width = (nice / view.mpp) + 'px';
    scaleBar.querySelector('span').textContent = nice >= 1000 ? `${nice / 1000} km` : `${nice} m`;
    const ms = performance.now() - t0;
    stats.drawMs = +ms.toFixed(1); stats.drawMax = Math.max(stats.drawMax, +ms.toFixed(1));
    if (!stats.openMs && openT0) stats.openMs = +(performance.now() - openT0).toFixed(1);
    if (sharpPending && !r.missing && !pending.size) { sharpPending = false; stats.sharpMs = Math.round(performance.now() - openT0); }
    dirty = again;
  }
  let layerSig = -1;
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
      api.opened = true; clampView(); hideCard(); closeEditor(); showFilters(false); padMode = false; setPadFocus(null); regionChip.hidden = true; draw();
    },
    close() { open = false; el.hidden = true; hideCard(); closeEditor(); showFilters(false); padMode = false; setPadFocus(null); want = []; mini.hidden = !miniOn; miniDirty = true; },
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
      regionChip.hidden = false; regionChip.innerHTML = `<b>${esc(land.name || land.about)}</b><span>${esc(land.about)} · ${land.size} km²</span>`;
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
      // a layer changed (a vehicle moved, a pin was added): drawn again, the open chips counted again
      if (layers.version !== layerSig) { layerSig = layers.version; dirty = true; if (!layersEl.hidden) renderFilters(); }
      if (dirty) draw();
    },
    stats,
    /** H13: an element inside the map's box for the game's own buttons (they hide under the card on phones). */
    slot,
    /** Where a spot is drawn now, in CSS pixels inside the map's box (the box the pins and taps share: lessons 69). */
    screenOf: (x, z) => toScreen(view, cw, ch, x, z),
    /** What a tap at (px, py) inside the map's box would open: { layer, item, kind } or null. */
    hit: (px, py, slop = coarse ? 14 : 8) => (lastPlan ? hitTest(lastPlan, px, py, slop) : null),
    get plan() { return lastPlan; },
    get focusItem() { return focusHit?.item || null; },
    /** Show a layer item's card (centred on it when asked). */
    openItem(layerId, itemId, { centre = false } = {}) {
      const L = layers.get(layerId), it = layers.items(layerId).find(i => i.id === itemId); if (!L || !it) return false;
      if (centre) { view.x = it.x; view.z = it.z; clampView(); dirty = true; }
      showItemCard(L, it); return true;
    },
    filters(on = layersEl.hidden) { showFilters(on); },
    addPin(x = view.x, z = view.z) { openEditor(null, x, z); },
    get cardOpen() { return !card.hidden; },
    get editorOpen() { return !editEl.hidden; },
    get filtersOpen() { return !layersEl.hidden; },
  };
  // (the camera follows the map's middle, so leaving with 1 flies from there)
  let ctlSync = () => {};
  api.follow = f => { ctlSync = () => f(view); };

  function landAt(x, z) {
    const seeds = realm.L?.seeds || []; let best = null, bd = Infinity;
    for (const s of seeds) { if (!s.inside || s.sea) continue; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
    return best && realm.features.find(f => f.kind === 'land' && f.regions?.includes(best.id));
  }
  // ---- tap: a pin's card, else a card with the place (and Fly here / Walk here); double tap walks there (the panel's map)
  function nameAt(x, z) {
    const { labels, markers } = labelsFor(view.mpp, fontScale());
    let best = null, bd = 26 * view.mpp;
    for (const m of markers) { const d = Math.hypot(m.x - x, m.z - z); if (d < bd) { bd = d; best = realm.features.find(f => f.id === m.id); } }
    if (!best) for (const l of labels) { if (l.kind === 'land') continue; const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = realm.features.find(f => f.id === l.id); } }
    return best;
  }
  const away = (x, z) => { const p = you(), far = p ? Math.hypot(p.x - x, p.z - z) : 0; return far > 50 ? `${km(far)} away` : 'you are here'; };
  function renderCard(title, sub, lines, buttons) {
    card.querySelector('b').textContent = title;
    card.querySelector('.rk-fm-card-t span').textContent = sub;
    const ul = card.querySelector('.rk-fm-card-l');
    ul.innerHTML = lines.map(t => `<li>${esc(t)}</li>`).join(''); ul.hidden = !lines.length;
    card.querySelector('.rk-fm-card-b').innerHTML = [...buttons, { go: 'close', label: '✕', aria: 'Close' }].map(b =>
      `<button type="button" data-go="${esc(b.go)}"${b.primary ? ' class="rk-primary"' : ''}${b.aria ? ` aria-label="${esc(b.aria)}"` : ''}${b.pressed !== undefined ? ` aria-pressed="${b.pressed}"` : ''}${b.disabled ? ' disabled' : ''}>${esc(b.label)}</button>`).join('');
    card.hidden = false; el.classList.add('rk-fm-busy'); dirty = true;
    if (padActive()) { const f = card.querySelector('.rk-fm-card-b button:not([disabled])'); setPadFocus(f); }
    else card.querySelector(`.rk-fm-card-b button${travel && cardItem === null ? '[data-go="fly"]' : ':not([disabled])'}`)?.focus({ preventScroll: true });
  }
  function showCard(x, z) {
    const f = nameAt(x, z), land = landAt(x, z);
    cardAt = [x, z]; cardItem = null;
    const h = Math.round(realm.heightAt(x, z, 8)), wet = realm.waterAt(x, z);
    const sub = [f ? f.about : land?.about, wet !== null && wet > realm.heightAt(x, z, 4) ? 'water' : `${Math.max(0, h)} m up`, away(x, z)].filter(Boolean).join(' · ');
    const btns = travel ? [{ go: 'fly', label: 'Fly here' }, { go: 'walk', label: 'Walk here', primary: true }] : [];
    if (pinsOn) btns.push(pins.list.length >= pins.max ? { go: 'pin', label: `Pins full (${pins.max})`, disabled: true } : { go: 'pin', label: 'Add pin', primary: !travel });
    if (!route || route.layer || route.x !== x) btns.push({ go: 'route', label: 'Mark route' });
    renderCard(f?.name || land?.name || 'Here', sub, [], btns);
  }
  const routed = ci => !!route && route.layer === ci.layer.id && route.id === ci.item.id;
  function showItemCard(L, it) {
    cardItem = { layer: L, item: it }; cardAt = [it.x, it.z];
    const c = it.card || {};
    const title = c.title || it.label || L.label;
    const sub = [c.title || it.label ? (it.kindLabel || L.label) : '', away(it.x, it.z)].filter(Boolean).join(' · ');
    const lines = c.lines || (it.sub ? [it.sub] : []);
    const btns = (c.actions || []).map(a => ({ go: 'act:' + a.id, label: a.label, primary: a.primary, disabled: a.disabled }));
    if (L.id === 'pins') { for (const a of pinOpts.actions?.(it) || []) btns.push({ go: 'act:' + a.id, label: a.label, primary: a.primary }); btns.push({ go: 'edit', label: 'Edit' }, { go: 'remove', label: 'Remove' }); }
    if (!it.noRoute) btns.push({ go: 'route', label: routed(cardItem) ? 'Route marked' : 'Mark route', pressed: routed(cardItem) });
    renderCard(title, sub, lines, btns);
  }
  function hideCard() { card.hidden = true; cardAt = null; cardItem = null; syncBusy(); }
  function syncBusy() { el.classList.toggle('rk-fm-busy', !card.hidden || !editEl.hidden || !layersEl.hidden); }
  function cardAtCentre() {
    const h = lastPlan ? hitTest(lastPlan, cw / 2, ch / 2, 18) : null;
    if (h) showItemCard(h.layer, h.item); else showCard(view.x, view.z);
  }
  function cardPress(go) {
    const at = cardAt, ci = cardItem; dirty = true; miniDirty = true;
    if (go === 'close') { hideCard(); return; }
    if (go === 'fly' || go === 'walk') { hideCard(); if (at) onGo(go, at[0], at[1]); return; }
    if (go === 'pin') { hideCard(); if (at) openEditor(null, at[0], at[1]); return; }
    if (go === 'route') {
      if (ci) { setRoute(routed(ci) ? null : { layer: ci.layer.id, id: ci.item.id }); showItemCard(ci.layer, ci.item); }
      else if (at) { setRoute({ x: at[0], z: at[1], label: card.querySelector('b').textContent }); hideCard(); }
      return;
    }
    if (!ci) return;
    if (go === 'edit') { hideCard(); openEditor(ci.item); return; }
    if (go === 'remove') { if (routed(ci)) setRoute(null); pins.remove(ci.item.id); pinsChanged(); hideCard(); return; }
    if (go.startsWith('act:')) {
      const id = go.slice(4);
      const r = ci.layer.id === 'pins' ? pinOpts.onAction?.(id, ci.item) : ci.layer.onAction?.(id, ci.item, ci.layer);
      if (r === 'keep') { const fresh = layers.items(ci.layer.id).find(i => i.id === ci.item.id); if (fresh) showItemCard(ci.layer, fresh); } else hideCard();
    }
  }
  card.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) cardPress(b.dataset.go); });
  const onTool = e => {
    const b = e.target.closest('[data-fm]'); if (!b) return; b.blur();
    const k = b.dataset.fm;
    if (k === 'close') { onClose(); dirty = true; return; }   // owner 12-11: a click / tap way out (Esc and B were the only ones)
    if (k === 'layers') { showFilters(layersEl.hidden); return; }
    if (k === 'overlay') { overlay.on = !overlay.on; b.classList.toggle('on', overlay.on); b.setAttribute('aria-pressed', overlay.on); dirty = true; miniDirty = true; return; }
    if (k === 'world') api.world(); else if (k === 'region') api.region(); else if (k === 'me') api.me();
    else zoomAt(k === 'in' ? 0.5 : 2, cw / 2, ch / 2);
  };
  tools.addEventListener('click', onTool); el.querySelector('.rk-fm-zoom').addEventListener('click', onTool);

  // ---- H13: the filter chips (one per layer, with its count; grouped)
  function renderFilters() {
    const chips = layers.chips(); const groups = [];
    for (const c of chips) { const g = groups.find(x => x.name === c.group); if (g) g.list.push(c); else groups.push({ name: c.group, list: [c] }); }
    const fmtCount = n => (typeof n === 'number' ? (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n))) : String(n));
    const focusId = padFocus?.dataset?.layer || padFocus?.dataset?.lf || null;
    layersEl.innerHTML = `<div class="rk-fm-layers-h"><b>Show on the map</b><span><button type="button" data-lf="all">All</button><button type="button" data-lf="none">None</button><button type="button" data-lf="done" class="rk-primary">Done</button></span></div>
      <div class="rk-fm-layers-s">${groups.map(g => `<div class="rk-fm-layers-g">${g.name ? `<h4>${esc(g.name)}</h4>` : ''}<div class="rk-fm-chips">${g.list.map(c =>
        `<button type="button" class="rk-chip${c.visible ? ' on' : ''}" data-layer="${esc(c.id)}" aria-pressed="${c.visible}">${shapeSvg(c.shape, c.colour, 18)}<span>${esc(c.label)}</span><b>${esc(fmtCount(c.count))}</b></button>`).join('')}</div></div>`).join('')}</div>`;
    if (focusId) setPadFocus(layersEl.querySelector(`[data-layer="${focusId}"], [data-lf="${focusId}"]`));
  }
  function showFilters(on) {
    if (on) { hideCard(); closeEditor(); renderFilters(); }
    layersEl.hidden = !on; syncBusy();
    const b = tools.querySelector('[data-fm="layers"]'); b.classList.toggle('on', on); b.setAttribute('aria-expanded', on);
    if (on && padActive()) setPadFocus(layersEl.querySelector('.rk-chip'));
    dirty = true;
  }
  layersEl.addEventListener('click', e => {
    const c = e.target.closest('[data-layer]'), f = e.target.closest('[data-lf]');
    if (c) { layers.toggle(c.dataset.layer); renderFilters(); dirty = true; miniDirty = true; }
    else if (f) {
      if (f.dataset.lf === 'done') { showFilters(false); return; }
      for (const ch2 of layers.chips()) layers.show(ch2.id, f.dataset.lf === 'all');
      renderFilters(); dirty = true; miniDirty = true;
    }
  });
  layers.onChange(() => { dirty = true; miniDirty = true; });

  // ---- H13: the player's own pins and their editor (inside the map's box)
  const pins = createPins();
  let pinsOn = false, pinOpts = {};
  const pinLayerItems = () => pins.list.map(p => ({ id: p.id, x: p.x, z: p.z, label: p.label, shape: p.shape, colour: PIN_COLOURS[p.color], always: true, edge: false, kindLabel: 'Your pin', card: { lines: [`${PIN_COLOUR_NAMES[p.color]} ${PIN_SHAPE_NAMES[p.shape].toLowerCase()}`] } }));
  function pinsChanged() { layers.version++; dirty = true; miniDirty = true; pinOpts.onChange?.(pins.list.map(p => ({ ...p }))); }
  let edit = null;
  function openEditor(pin, x, z) {
    if (!pinsOn) return;
    if (!pin && pins.list.length >= pins.max) return;
    hideCard(); showFilters(false);
    edit = pin ? { id: pin.id, x: pin.x, z: pin.z, label: pin.label, shape: pin.shape, color: PIN_COLOURS.indexOf(pin.colour) } : { id: null, x, z, label: '', shape: edit?.lastShape || 'flag', color: edit?.lastColor ?? 0 };
    renderEditor(); editEl.hidden = false; syncBusy(); dirty = true;
    if (padActive()) setPadFocus(editEl.querySelector('[data-pe="save"]')); else if (!coarse) editEl.querySelector('input').focus({ preventScroll: true });
  }
  function renderEditor() {
    const e = edit, col = PIN_COLOURS[e.color] || PIN_COLOURS[0];
    const focusKey = padFocus ? ['pe', 'shape', 'color'].map(k => padFocus.dataset[k] !== undefined ? `[data-${k}="${padFocus.dataset[k]}"]` : '').join('') : '';
    const val = editEl.querySelector('input')?.value;
    editEl.innerHTML = `<div class="rk-fm-edit-h"><b>${e.id ? 'Edit pin' : 'New pin'}</b><span>${e.id ? '' : `${pins.list.length + 1} of ${pins.max}`}</span></div>
      <label class="rk-fm-edit-name"><span>Name</span><input type="text" maxlength="${pins.labelMax}" placeholder="Pin ${pins.list.length + 1}" value="${esc(val ?? e.label)}" enterkeyhint="done"></label>
      <div class="rk-fm-edit-row" role="group" aria-label="Shape">${PIN_SHAPES.map(s => `<button type="button" data-shape="${s}" aria-label="${PIN_SHAPE_NAMES[s]}" aria-pressed="${s === e.shape}">${shapeSvg(s, col, 22)}</button>`).join('')}</div>
      <div class="rk-fm-edit-row" role="group" aria-label="Colour">${PIN_COLOURS.map((c, i) => `<button type="button" data-color="${i}" aria-label="${PIN_COLOUR_NAMES[i]}" aria-pressed="${i === e.color}">${shapeSvg(e.shape, c, 22)}</button>`).join('')}</div>
      <div class="rk-fm-edit-b"><button type="button" data-pe="save" class="rk-primary">${e.id ? 'Save' : 'Add pin'}</button><button type="button" data-pe="cancel">Cancel</button></div>`;
    if (focusKey) setPadFocus(editEl.querySelector(focusKey));
  }
  function closeEditor() { if (editEl.hidden) return; editEl.hidden = true; syncBusy(); dirty = true; }
  function saveEditor() {
    const e = edit, label = editEl.querySelector('input').value;
    const p = { x: e.x, z: e.z, label, shape: e.shape, color: e.color };
    const done = e.id ? pins.edit(e.id, p) : pins.add(p);
    edit = { lastShape: e.shape, lastColor: e.color };
    closeEditor();
    if (done) pinsChanged();
  }
  editEl.addEventListener('click', ev => {
    const s = ev.target.closest('[data-shape]'), c = ev.target.closest('[data-color]'), b = ev.target.closest('[data-pe]');
    if (s) { edit.shape = s.dataset.shape; renderEditor(); }
    else if (c) { edit.color = +c.dataset.color; renderEditor(); }
    else if (b) { if (b.dataset.pe === 'save') saveEditor(); else closeEditor(); }
  });
  editEl.addEventListener('keydown', ev => {
    if (ev.target.tagName !== 'INPUT') return;
    ev.stopPropagation();
    if (ev.key === 'Enter') { ev.preventDefault(); saveEditor(); } else if (ev.key === 'Escape') { ev.preventDefault(); closeEditor(); }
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
      const r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, x = view.x + (px - cw / 2) * view.mpp, z = view.z + (py - ch / 2) * view.mpp;
      const now = performance.now();
      const h = lastPlan ? hitTest(lastPlan, px, py, e.pointerType === 'touch' || coarse ? 14 : 8) : null;
      if (!editEl.hidden) closeEditor();
      if (!layersEl.hidden) showFilters(false);
      if (h) { showItemCard(h.layer, h.item); lastTap = 0; }
      else if (travel && now - lastTap < 350 && x > 0 && z > 0 && x < S && z < S) { hideCard(); onGo('walk', x, z); lastTap = 0; }
      else { if (x > 0 && z > 0 && x < S && z < S) showCard(x, z); else hideCard(); lastTap = now; }
    }
    downAt = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); pinch0 = null; downAt = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.pow(1.0018, Math.max(-300, Math.min(300, e.deltaY))), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  /** Back one step: the pin editor, then the filters, then the card, then the controller's button row, then the map. */
  function backOne() {
    dirty = true;
    if (!editEl.hidden) { closeEditor(); return; }
    if (!layersEl.hidden) { showFilters(false); return; }
    if (!card.hidden) { hideCard(); setPadFocus(null); return; }
    if (padMode) { padMode = false; setPadFocus(null); return; }
    onClose();
  }
  // ---- keys while open: + / − (or E / Q) zoom, Enter shows the card for the middle, Esc steps back (then closes the map)
  let keyZoom = 0;
  addEventListener('keydown', e => {
    if (!open || /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '')) return;
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'KeyE') keyZoom = 1;
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'KeyQ') keyZoom = -1;
    else if (e.code === 'Enter' && card.hidden && editEl.hidden && layersEl.hidden && !(document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON')) { cardAtCentre(); e.preventDefault(); }
    else if (e.code === 'Escape') backOne();
  });
  addEventListener('keyup', e => { if (['Equal', 'NumpadAdd', 'KeyE', 'Minus', 'NumpadSubtract', 'KeyQ'].includes(e.code)) keyZoom = 0; });
  // ---- controller: A the card for what is under the crosshair (a pin first, else the place), X adds a pin there, Y the
  // filters, the d-pad walks the buttons of whatever is open (or the map's own buttons: the tools, the game's), A presses,
  // B steps back (then closes the map), LB / RB zoom
  let padPrev = [], padUsed = 0, padMode = false, padFocus = null;
  const padActive = () => performance.now() - padUsed < 4000;
  const shown = b => !b.disabled && b.getClientRects().length > 0 && !b.closest('[hidden]');
  const focusables = scope => [...scope.querySelectorAll('button, input')].filter(shown);
  function setPadFocus(b) {
    padFocus?.classList.remove('rk-pad-focus');
    padFocus = b || null;
    if (padFocus) { padFocus.classList.add('rk-pad-focus'); padFocus.focus({ preventScroll: true }); padFocus.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
  }
  function padMove(scope, dx, dy) {
    const all = focusables(scope); if (!all.length) return;
    if (!padFocus || !all.includes(padFocus)) { setPadFocus(all[0]); return; }
    // left / right: the next or previous button in reading order (chips wrap, rows differ in length); up / down: the
    // nearest one that way on screen
    if (dx) { const k = all.indexOf(padFocus) + dx; if (k >= 0 && k < all.length) setPadFocus(all[k]); return; }
    const r0 = padFocus.getBoundingClientRect(), c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
    let best = null, bs = Infinity;
    for (const b of all) {
      if (b === padFocus) continue;
      const r = b.getBoundingClientRect(), vx = r.left + r.width / 2 - c0[0], vy = r.top + r.height / 2 - c0[1];
      const along = vx * dx + vy * dy, across = Math.abs(vx * dy - vy * dx);
      if (along <= 2) continue;
      const s = along + across * 2.2; if (s < bs) { bs = s; best = b; }
    }
    if (best) setPadFocus(best);
  }
  function readPad(dt) {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!p) return;
    const b = k => !!p.buttons[k]?.pressed, edge = k => b(k) && !padPrev[k];
    if (p.buttons.some(x => x.pressed) || p.axes.some(a => Math.abs(a) > 0.3)) { if (!padActive()) dirty = true; padUsed = performance.now(); }
    const scope = !editEl.hidden ? editEl : !layersEl.hidden ? layersEl : !card.hidden ? card : padMode ? el : null;
    const dir = edge(12) ? [0, -1] : edge(13) ? [0, 1] : edge(14) ? [-1, 0] : edge(15) ? [1, 0] : null;
    if (scope) {
      if (dir) padMove(scope, dir[0], dir[1]);
      if (edge(0)) { const t = padFocus && scope.contains(padFocus) && shown(padFocus) ? padFocus : focusables(scope)[0]; if (t) { if (t.tagName === 'INPUT') t.focus(); else t.click(); } }
      if (edge(1)) backOne();
      if (edge(3) && scope === layersEl) showFilters(false);
    } else {
      if (edge(0)) cardAtCentre();
      if (edge(2) && pinsOn) openEditor(null, view.x, view.z);
      if (edge(3)) showFilters(true);
      if (dir) { padMode = true; padMove(el, dir[0], dir[1]); }
      if (edge(1)) backOne();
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
  let miniOn = true, miniDirty = true, miniView = { x: 0, z: 0, mpp: 8 }, miniLast = '', miniFrame = 0, miniSig = -1, miniT = 0;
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
      // H13: the layers move too (vehicles, a scanner's rings): drawn again when they changed or every half second
      const now = performance.now(), live = layers.version !== miniSig || now - miniT > 500;
      if (k === miniLast && !miniDirty && !live) return;
      miniLast = k; miniDirty = false; miniSig = layers.version; miniT = now;
      miniView = { x: p.x, z: p.z, mpp };
      const wl = wishFor(miniView, w, w, d, 1000);
      want = wl.list.sort((a, b) => a.pri - b.pri);
      pump(2, true);                  // ahead of trees and grass (a piece at a time: the ground still comes first)
      const r = drawView(mc, miniView, w, w, d, { cap: 3, scale: 0.78, inside: true, mini: true, keepOff: [[w / 2 - 14, 0, w / 2 + 14, 20]], youScale: 0.9 });
      stats.miniPins = r.plan ? r.plan.pins.length : 0;
      miniApi.plan = r.plan;
    },
    el: mini,
    plan: null,
    get view() { return miniView; },
  };

  // ------------------------------------------------------------------ H13: the layers and pins on the outside
  layers.refresh = () => { layers.version++; dirty = true; miniDirty = true; };
  const pinsApi = {
    /** Turn on the player's own pins: list (saved by the game), onChange(list) after every add / edit / remove,
     *  actions(pin) → [{ id, label }] more buttons on a pin's card, onAction(id, pin); max (60), labelMax (24). */
    enable(o = {}) {
      pinOpts = o; pinsOn = true;
      if (o.max) pins.max = o.max; if (o.labelMax) pins.labelMax = o.labelMax;
      pins.set(o.list || []);
      if (!layers.has('pins')) layers.add({ id: 'pins', label: o.label || 'Your pins', colour: PIN_COLOURS[0], shape: 'flag', group: o.group || '', order: o.order ?? -5, items: pinLayerItems, edge: false, miniRange: Infinity });
      layers.refresh();
    },
    get on() { return pinsOn; },
    get list() { return pins.list.map(p => ({ ...p })); },
    /** Replace the list (a save loaded, a co-op room's pins): no onChange. */
    set(list) { pins.set(list); layers.refresh(); },
    add(p) { const c = pins.add(p); if (c) pinsChanged(); return c; },
    edit(id, p) { const c = pins.edit(id, p); if (c) pinsChanged(); return c; },
    remove(id) { const ok = pins.remove(id); if (ok) pinsChanged(); return ok; },
    get max() { return pins.max; },
  };
  function setRoute(t) {
    route = t && (t.layer || (Number.isFinite(t.x) && Number.isFinite(t.z))) ? { ...t } : null;
    layers.refresh(); routeListeners.forEach(f => f(route));
  }
  const routeListeners = new Set();

  return {
    full: api, mini: miniApi, stats, items,
    layers, pins: pinsApi,
    /** H13: a dashed line from you to a spot ({ x, z, label }) or a layer's item ({ layer, id }: it follows it); null clears. */
    setRoute,
    get route() { return route ? { ...route } : null; },
    onRoute(fn) { routeListeners.add(fn); return () => routeListeners.delete(fn); },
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
