// Net Kit page — the top-down map: shaded ground, water, roads by tier, towns (houses, walls, gates), crossings as
// coloured markers. Drag to move, wheel / pinch to zoom, tap a crossing to pick it.
import { ROAD } from './roads.js';

export const KIND_COLOUR = {
  ford: '#5bb0d6', stepping: '#8fc4dc', footbridge: '#d6b27a', wood: '#c29060', trestle: '#a8784a', covered: '#c0604a',
  stone: '#b8bec6', humpback: '#9aa2ac', viaduct: '#7c8590', drawbridge: '#e0b45e', culvert: '#8ea07a',
  'flat-timber': '#d49a5c', 'flat-stone': '#c8c0b0', 'multi-arch': '#a4acb6', 'long-trestle': '#b4844e', 'wide-road': '#e6e0d4',
};
export const KIND_LABEL = {
  ford: 'Ford', stepping: 'Stepping stones', footbridge: 'Plank footbridge', wood: 'Timber bridge', trestle: 'Timber trestle', covered: 'Covered timber bridge',
  stone: 'Arched stone bridge', humpback: 'Humpback arch', viaduct: 'Stone viaduct', drawbridge: 'Drawbridge', culvert: 'Culvert',
  'flat-timber': 'Flat timber bridge', 'flat-stone': 'Flat stone bridge', 'multi-arch': 'Multi-arch stone bridge', 'long-trestle': 'Long timber bridge', 'wide-road': 'Wide road bridge',
};
export const TIER_COLOUR = { highway: '#f0d9a8', road: '#d8c29a', track: '#b59d7c', path: '#a08c70' };

export function createMap(canvas, { onPick = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  let net = null, base = null, layers = { rivers: true, roads: true, towns: true, walls: true }, picked = null;
  const view = { s: 1, x: 0, z: 0 };          // px per metre, the world point at the canvas centre
  let W = 0, H = 0, dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect(); W = r.width; H = r.height;
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    draw();
  }
  const toPx = (x, z) => [(x - view.x) * view.s + W / 2, (z - view.z) * view.s + H / 2];
  const toWorld = (px, pz) => [(px - W / 2) / view.s + view.x, (pz - H / 2) / view.s + view.z];

  /** The ground picture, once per network: height tints, hill shading from the north-west, water. */
  function bake() {
    const g = net.T.fine, step = g.nx > 600 ? 2 : 1, nx = Math.ceil(g.nx / step), nz = Math.ceil(g.nz / step);
    const c = document.createElement('canvas'); c.width = nx; c.height = nz;
    const cx = c.getContext('2d'), img = cx.createImageData(nx, nz), D = g.data, Wd = net.water.data;
    let lo = Infinity, hi = -Infinity; for (const v of D) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const gi = Math.min(g.nx - 1, i * step), gk = Math.min(g.nz - 1, k * step), j = gk * g.nx + gi, h = D[j];
      const hx = D[gk * g.nx + Math.min(g.nx - 1, gi + 1)] - D[gk * g.nx + Math.max(0, gi - 1)], hz = D[Math.min(g.nz - 1, gk + 1) * g.nx + gi] - D[Math.max(0, gk - 1) * g.nx + gi];
      const shade = Math.max(0.55, Math.min(1.25, 1 - (hx + hz) * 0.35 / g.cell));
      const t = (h - lo) / (hi - lo || 1);
      let r = 120 + 70 * t, gg = 150 + 40 * t - 30 * t * t, b = 90 + 40 * t;
      if (t > 0.72) { const u = (t - 0.72) / 0.28; r += (170 - r) * u; gg += (160 - gg) * u; b += (140 - b) * u; }
      const w = Wd[j];
      if (!Number.isNaN(w) && w - h > 0.02) { const d = Math.min(1, (w - h) / 2); r = 92 - 40 * d; gg = 150 - 40 * d; b = 190 - 20 * d; }
      const o = (k * nx + i) * 4;
      img.data[o] = r * shade; img.data[o + 1] = gg * shade; img.data[o + 2] = b * shade; img.data[o + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    return { canvas: c, x0: g.minX, z0: g.minZ, w: (nx) * g.cell * step, h: (nz) * g.cell * step };
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c0e10'; ctx.fillRect(0, 0, W, H);
    if (!net) return;
    const [bx, bz] = toPx(base.x0, base.z0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base.canvas, bx, bz, base.w * view.s, base.h * view.s);
    const line = (pts, w, col, close = false) => { if (pts.length < 2) return; ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = toPx(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (close) ctx.closePath(); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // rivers as lines too, so a narrow stream still shows when zoomed out
    if (layers.rivers) for (const r of net.waters) {
      if (r.kind === 'moat') { line(r.pts, Math.max(1.5, r.width[0] * view.s), 'rgba(80,150,190,.85)', true); continue; }
      for (let i = 0; i < r.pts.length - 1; i += 1) line([r.pts[i], r.pts[i + 1]], Math.max(1.2, r.width[i] * view.s * 0.9), 'rgba(70,140,185,.8)');
    }
    // town grounds
    if (layers.towns) for (const p of net.places) if (p.radius > 20) { const [x, y] = toPx(p.at[0], p.at[1]); ctx.beginPath(); ctx.arc(x, y, p.radius * view.s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(236,228,210,.06)'; ctx.fill(); }
    if (layers.roads) {
      const order = ['path', 'track', 'road', 'highway'];
      for (const t of order) for (const r of net.roads) if (r.tier === t) { line(r.pts, Math.max(1.6, (r.width + 1.2) * view.s), 'rgba(40,30,20,.55)'); }
      for (const t of order) for (const r of net.roads) if (r.tier === t) { line(r.pts, Math.max(1, r.width * view.s), TIER_COLOUR[t]); }
    }
    if (layers.towns) for (const t of net.towns) {
      ctx.fillStyle = 'rgba(170,80,60,.95)';
      for (const h of t.houses) box(h.house.at, h.house.w ?? h.house.cells[0] * 3, h.house.d ?? h.house.cells[1] * 3, h.house.facing);
      for (const m of t.desc.markets) { ctx.fillStyle = 'rgba(220,205,170,.75)'; box(m.at, m.size[0], m.size[1], m.yaw); }
    }
    if (layers.walls) for (const t of net.towns) for (const w of t.walls) {
      for (const r of w.rings) line(r.line, Math.max(1.5, 2.2 * view.s), r.kind === 'town' ? '#3b3f46' : '#4a4038', true);
      ctx.fillStyle = '#e0b45e'; for (const g of w.gates || []) { const [x, y] = toPx(g.centre[0], g.centre[1]); ctx.beginPath(); ctx.arc(x, y, Math.max(3, 3 * view.s), 0, Math.PI * 2); ctx.fill(); }
      if (layers.towns) { ctx.fillStyle = 'rgba(120,110,100,.95)'; for (const h of t.wallHouses || []) box(h.house.at, h.house.w ?? 8, h.house.d ?? 8, h.house.facing); }
    }
    // crossings: the deck as a bar in its colour, a marker on top
    for (const c of net.crossings) {
      const col = KIND_COLOUR[c.kind] || '#fff';
      line([c.spec.a, c.spec.b], Math.max(3, (c.bridgeWidth ?? c.spec.width) * view.s), col);
      const [x, y] = toPx(c.at[0], c.at[1]), R = c.id === picked ? 10 : 7;
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = c.id === picked ? 3 : 1.5; ctx.strokeStyle = c.id === picked ? '#fff' : 'rgba(0,0,0,.7)'; ctx.stroke();
    }
    // names
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const p of [...net.places, ...net.exits]) {
      const [x, y] = toPx(p.at[0], p.at[1]);
      const name = p.kind === 'exit' ? p.name : p.name;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,12,14,.85)'; ctx.strokeText(name, x, y - (p.radius > 20 ? Math.min(40, p.radius * view.s) + 6 : 10));
      ctx.fillStyle = p.kind === 'exit' ? '#c8d8e8' : '#f3ead6'; ctx.fillText(name, x, y - (p.radius > 20 ? Math.min(40, p.radius * view.s) + 6 : 10));
      if (p.radius <= 20) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = '#f3ead6'; ctx.fill(); }
    }
  }
  function box(at, w, d, yaw = 0) {
    const [x, y] = toPx(at[0], at[1]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); ctx.fillRect(-w * view.s / 2, -d * view.s / 2, Math.max(1.5, w * view.s), Math.max(1.5, d * view.s)); ctx.restore();
  }

  function fit() { if (!net) return; const [x0, z0, x1, z1] = net.T.bounds; view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2; view.s = Math.min(W / (x1 - x0), H / (z1 - z0)) * 0.96; draw(); }
  function zoomAt(px, pz, f) { const [wx, wz] = toWorld(px, pz); view.s = Math.max(0.2, Math.min(40, view.s * f)); const [ax, az] = toWorld(px, pz); view.x += wx - ax; view.z += wz - az; draw(); }
  function focus(x, z, s = 4) { view.x = x; view.z = z; view.s = s; draw(); }

  // pointers: one = drag (a tap picks), two = pinch
  const pts = new Map(); let moved = 0, pinch = null;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: view.s }; } });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId), now = [e.offsetX, e.offsetY]; pts.set(e.pointerId, now);
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; zoomAt(mx, mz, (pinch.s * d / pinch.d) / view.s); moved += 10; return; }
    view.x -= (now[0] - prev[0]) / view.s; view.z -= (now[1] - prev[1]) / view.s; moved += Math.abs(now[0] - prev[0]) + Math.abs(now[1] - prev[1]); draw();
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (moved < 6 && net) {
      let best = null; for (const c of net.crossings) { const [x, y] = toPx(c.at[0], c.at[1]), d = Math.hypot(x - e.offsetX, y - e.offsetY); if (d < 22 && (!best || d < best.d)) best = { d, c }; }
      if (best) onPick(best.c.id);
    }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.18 : 1 / 1.18); }, { passive: false });
  new ResizeObserver(resize).observe(canvas);

  return {
    setNet(n) { net = n; base = bake(); resize(); fit(); },
    setLayers(l) { layers = { ...layers, ...l }; draw(); },
    select(id) { picked = id; draw(); },
    focus, fit, draw, resize,
    zoom(f) { zoomAt(W / 2, H / 2, f); },
  };
}
export { ROAD };
