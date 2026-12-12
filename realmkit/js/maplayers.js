// Realm Kit H13 — map layers: a game's own pins, areas and lines on the full map and the corner map, with filter chips.
// PURE apart from the drawing helpers (they take a canvas context): the registry, where each pin lands on screen, which
// labels fit, what a tap / the controller's crosshair hits — so Node tests check that a clickable spot and its drawing
// share one box (lessons 69) at any window size.
//
//   const reg = createLayers({ roadSurface })      (js/mapview.js makes one: maps.layers)
//   reg.add({ id, label, colour, shape, items, visible, group, order, mini, miniRange, labelMpp, subMpp, count, chip,
//             edge, onAction, draw })
//       items      [] or () => []   each { id, x, z, label?, sub?, shape?, colour?, area? (radius m: a shaded circle),
//                                   line? ([x, z, x, z…]: a route), card? { title?, lines?: [], actions?: [{ id, label,
//                                   primary? }] }, always? (label at every zoom), edge? (kept on the corner map's rim when
//                                   off it), noRoute? (no Mark route on its card) }
//       visible    on at first (the filter chip)            group  a heading the chip sits under (chips panel)
//       order      lower = drawn on top and kept first when more than `cap` pins are in view (default: the add order)
//       mini       drawn on the corner map (default true)   miniRange  only this close to you on the corner map (m)
//       labelMpp   labels shown closer in than this many metres a pixel (16)   subMpp  the second line (6)
//       always     labels at every zoom (or per item)    noLabel  never a label    pinR  the pin's size (px; 8, corner map 4.5)
//       full       false: only on the corner map (the marked route's end)   edge  items kept on the corner map's rim
//       count      () => number | string for the chip (default: the number of items)
//       chip       false: no chip (always drawn: effects, the rings of a scanner)
//       onAction   (actionId, item, layer) a card button the game owns   draw  (ctx, view, w, h, mini) drawn under the pins
//   reg.set(id, patch) · remove(id) · get(id) · list() · items(id) · visible(id) · show(id, on) · toggle(id)
//   reg.hidden() → [ids off] · setHidden(ids) · onChange(fn(hiddenIds)) · chips() → the chip rows · version
//   Built in (js/mapview.js registers them): roads by surface — 'roads.paved' · 'roads.gravel' · 'roads.dirt' ·
//   'roads.trail' — the realm's generated roads (by ROAD_SURFACE of their class) and a game's laid roads (by their
//   meta.surface) together; 'pins' — the player's own pins (createPins).
//
//   planLayers(reg, view, w, h, opts) → { pins, dots, areas, lines, boxes }   where everything lands (CSS pixels)
//   hitTest(plan, px, py, slop) → { layer, item, kind } | null               the pin / line / area under a point
//   toScreen(view, w, h, x, z) → [px, py] · toWorld(view, w, h, px, py) → [x, z]
//   drawShape(ctx, shape, x, y, r, fill, edge) · drawPlan(ctx, plan, opts)
//   createPins({ max, labelMax }) → the player's pins: list · set(list) · add(p) · edit(id, p) · remove(id) · clean(p)

export const PIN_SHAPES = ['circle', 'square', 'diamond', 'triangle', 'star', 'hex', 'drop', 'flag'];
export const PIN_COLOURS = ['#e0533d', '#f08a3c', '#f0c84c', '#6cc070', '#3fb5a8', '#4f86d8', '#a46be0', '#ece6d6'];
export const PIN_COLOUR_NAMES = ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Violet', 'White'];
export const PIN_SHAPE_NAMES = { circle: 'Circle', square: 'Square', diamond: 'Diamond', triangle: 'Triangle', star: 'Star', hex: 'Hexagon', drop: 'Drop', flag: 'Flag' };
/** The surface the realm's generated roads are drawn and counted as (Drive Kit's realm-ground.js grips them the same way). */
export const ROAD_SURFACE = { highway: 'gravel', road: 'dirt', track: 'dirt', trail: 'trail', footpath: 'trail' };
export const ROAD_LAYERS = [
  { id: 'roads.paved', surface: 'paved', label: 'Paved roads', colour: '#7d848c' },
  { id: 'roads.gravel', surface: 'gravel', label: 'Gravel roads', colour: '#cfc8b8' },
  { id: 'roads.dirt', surface: 'dirt', label: 'Dirt roads', colour: '#c89a63' },
  { id: 'roads.trail', surface: 'trail', label: 'Trails', colour: '#7a5434' },
];
const INK = '#2b1d10', HALO = 'rgba(246, 239, 220, .95)', LABEL_INK = '#3e2a16';

export const toScreen = (v, w, h, x, z) => [(x - v.x) / v.mpp + w / 2, (z - v.z) / v.mpp + h / 2];
export const toWorld = (v, w, h, px, py) => [v.x + (px - w / 2) * v.mpp, v.z + (py - h / 2) * v.mpp];

// ------------------------------------------------------------------ the registry
export function createLayers() {
  const layers = new Map();
  const listeners = new Set();
  let n = 0;
  const reg = {
    version: 0,
    add(def) {
      if (!def || typeof def.id !== 'string' || !def.id) throw new Error('Realm Kit map layer: needs an id');
      const L = { label: def.id, colour: '#f0b44c', shape: 'circle', items: [], visible: true, group: '', order: n++, mini: true, miniRange: Infinity, labelMpp: 16, subMpp: 6, chip: true, ...def };
      layers.set(def.id, L); reg.version++;
      return L;
    },
    set(id, patch) { const L = layers.get(id); if (!L) return null; Object.assign(L, patch); reg.version++; return L; },
    remove(id) { const had = layers.delete(id); if (had) reg.version++; return had; },
    get: id => layers.get(id) || null,
    has: id => layers.has(id),
    list: () => [...layers.values()],
    items(id) { const L = layers.get(id); if (!L) return []; const it = typeof L.items === 'function' ? L.items() : L.items; return Array.isArray(it) ? it : []; },
    visible: id => layers.get(id)?.visible !== false,
    show(id, on) {
      const L = layers.get(id); if (!L || L.visible === !!on) return;
      L.visible = !!on; reg.version++;
      const off = reg.hidden(); for (const f of listeners) f(off);
    },
    toggle(id) { reg.show(id, !reg.visible(id)); return reg.visible(id); },
    hidden: () => [...layers.values()].filter(L => L.chip !== false && L.visible === false).map(L => L.id),
    /** Turn off exactly these (a saved filter set); every other chip on. */
    setHidden(ids = []) { const off = new Set(ids); for (const L of layers.values()) if (L.chip !== false) L.visible = !off.has(L.id); reg.version++; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** The filter chips: [{ id, label, group, colour, shape, count, visible }] in order. */
    chips() {
      return [...layers.values()].filter(L => L.chip !== false).sort((a, b) => groupKey(a) - groupKey(b) || a.order - b.order).map(L => ({
        id: L.id, label: L.label, group: L.group || '', colour: L.colour, shape: L.shape,
        count: typeof L.count === 'function' ? L.count() : reg.items(L.id).length, visible: L.visible !== false,
      }));
    },
  };
  // chips keep their groups together (first appearance of a group decides its place)
  const groupFirst = new Map();
  function groupKey(L) { const g = L.group || L.id; if (!groupFirst.has(g)) groupFirst.set(g, L.order); return Math.min(groupFirst.get(g), L.order); }
  return reg;
}

// ------------------------------------------------------------------ the player's own pins
export function createPins({ max = 60, labelMax = 24 } = {}) {
  let list = [], next = 1;
  const clean = (p, old = {}) => {
    const x = Number(p.x ?? p.at?.[0] ?? old.x), z = Number(p.z ?? (p.at ? p.at[p.at.length - 1] : undefined) ?? old.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const shape = PIN_SHAPES.includes(p.shape) ? p.shape : PIN_SHAPES.includes(old.shape) ? old.shape : 'circle';
    const ci = Number.isInteger(p.color) ? p.color : Number.isInteger(old.color) ? old.color : 0;
    const label = String(p.label ?? old.label ?? '').replace(/\s+/g, ' ').trim().slice(0, P.labelMax);
    return { id: String(p.id || old.id || ''), x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, shape, color: Math.max(0, Math.min(PIN_COLOURS.length - 1, ci)), label };
  };
  const P = {
    max, labelMax, clean,
    get list() { return list; },
    set(arr = []) {
      list = [];
      for (const p of arr) { const c = clean(p || {}); if (!c) continue; if (!c.id || list.some(q => q.id === c.id)) c.id = 'pin' + next++; list.push(c); if (list.length >= P.max) break; }
      for (const p of list) { const m = /^pin(\d+)$/.exec(p.id); if (m) next = Math.max(next, +m[1] + 1); }
      return list;
    },
    add(p) { if (list.length >= P.max) return null; const c = clean(p); if (!c) return null; c.id = c.id && !list.some(q => q.id === c.id) ? c.id : 'pin' + next++; if (!c.label) c.label = `Pin ${list.length + 1}`; list = [...list, c]; return c; },
    edit(id, p) { const k = list.findIndex(q => q.id === id); if (k < 0) return null; const c = clean({ ...p, id }, list[k]); if (!c) return null; if (!c.label) c.label = list[k].label; list = list.map((q, i) => (i === k ? c : q)); return c; },
    remove(id) { const before = list.length; list = list.filter(q => q.id !== id); return list.length < before; },
  };
  return P;
}

// ------------------------------------------------------------------ where everything lands
/** opts: { mini, cap (60), measure(text, font) → px, you: { x, z }, reserve: [[x0, y0, x1, y1]…] UI boxes labels keep
 *  out of, font, subFont, pinR }. Pins in view in layer order (then nearest the middle); past `cap`, small dots. */
export function planLayers(reg, view, w, h, opts = {}) {
  const mini = !!opts.mini, cap = opts.cap ?? (mini ? 40 : 60), R = opts.pinR ?? (mini ? 4.5 : 8);
  const measure = opts.measure || ((t, f) => t.length * (/11px/.test(f) ? 5.6 : 6.6));
  const font = opts.font || '700 12px system-ui, sans-serif', subFont = opts.subFont || '500 11px system-ui, sans-serif';
  const you = opts.you || null, pad = 24;
  const out = { pins: [], dots: [], areas: [], lines: [], boxes: [], labels: 0 };
  const cand = [];
  const layers = reg.list().filter(L => L.visible !== false && !(mini && L.mini === false) && !(!mini && L.full === false)).sort((a, b) => a.order - b.order);
  for (const L of layers) {
    for (const it of reg.items(L.id)) {
      if (!it || !Number.isFinite(it.x) || !Number.isFinite(it.z)) continue;
      if (mini && you && Number.isFinite(L.miniRange) && Math.hypot(it.x - you.x, it.z - you.z) > L.miniRange) continue;
      const [px, py] = toScreen(view, w, h, it.x, it.z);
      if (it.line) {
        const pts = []; for (let i = 0; i + 1 < it.line.length; i += 2) pts.push(toScreen(view, w, h, it.line[i], it.line[i + 1]));
        out.lines.push({ layer: L, item: it, pts, colour: it.colour || L.colour, dashed: !!it.dashed });
        continue;
      }
      if (it.area) {
        const r = it.area / view.mpp;
        if (px + r < 0 || py + r < 0 || px - r > w || py - r > h) continue;
        out.areas.push({ layer: L, item: it, px, py, r, colour: it.colour || L.colour });
        continue;
      }
      const on = px > -pad && py > -pad && px < w + pad && py < h + pad;
      if (!on) { if (mini && (it.edge || L.edge)) cand.push({ L, it, px, py, rim: true }); continue; }
      cand.push({ L, it, px, py, d: Math.hypot(px - w / 2, py - h / 2) });
    }
  }
  // the rim marks (corner map: home and a marked route stay in sight as arrows on the edge)
  const rim = cand.filter(c => c.rim);
  const inView = cand.filter(c => !c.rim).sort((a, b) => a.L.order - b.L.order || a.d - b.d);
  for (const c of rim) {
    const cx = w / 2, cy = h / 2, dx = c.px - cx, dy = c.py - cy, k = Math.min((w / 2 - 9) / Math.abs(dx || 1e-6), (h / 2 - 9) / Math.abs(dy || 1e-6));
    out.pins.push({ layer: c.L, item: c.it, px: cx + dx * k, py: cy + dy * k, r: R * 0.9, shape: c.it.shape || c.L.shape, colour: c.it.colour || c.L.colour, rim: Math.atan2(dy, dx) });
  }
  const taken = [...(opts.reserve || [])];
  const hit = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  inView.forEach((c, k) => {
    if (k >= cap) { out.dots.push({ layer: c.L, item: c.it, px: c.px, py: c.py, colour: c.it.colour || c.L.colour }); return; }
    const r = mini ? Math.min(R, c.L.pinR ?? R) : (c.L.pinR ?? R);
    const p = { layer: c.L, item: c.it, px: c.px, py: c.py, r, shape: c.it.shape || c.L.shape, colour: c.it.colour || c.L.colour, label: null };
    out.pins.push(p);
    if (r >= 5) taken.push([c.px - r - 2, c.py - r * 1.4 - 2, c.px + r + 2, c.py + r * 1.2 + 2]);   // (tiny marks never push a name away)
  });
  // a route's rate at its middle and an area's name in its middle (a small tag), before the pins' labels
  if (!mini) {
    for (const l of out.lines) if (l.item.label && l.pts.length > 1) {
      const m = l.pts[Math.floor((l.pts.length - 1) / 2)], m2 = l.pts[Math.floor((l.pts.length - 1) / 2) + 1] || m;
      const tw = measure(l.item.label, subFont) + 8, x = (m[0] + m2[0]) / 2, y = (m[1] + m2[1]) / 2;
      const b = [x - tw / 2, y - 8, x + tw / 2, y + 8];
      if (!hit(b) && b[0] > 2 && b[1] > 2 && b[2] < w - 2 && b[3] < h - 2) { l.labelAt = [x, y, tw]; taken.push(b); out.boxes.push(b); }
    }
    for (const a of out.areas) if (a.item.label && a.r > 18) {
      const tw = measure(a.item.label, subFont) + 8, b = [a.px - tw / 2, a.py - 8, a.px + tw / 2, a.py + 8];
      if (!hit(b) && b[0] > 2 && b[1] > 2 && b[2] < w - 2 && b[3] < h - 2) { a.labelAt = [a.px, a.py, tw]; taken.push(b); out.boxes.push(b); }
    }
  }
  // labels: on the full map, closer in than the layer's labelMpp (or always), placed below / right / above / left of the
  // pin, never over another label, a pin or the page's buttons; the most important first
  if (!mini) {
    for (const p of out.pins) {
      if (p.rim) continue;
      const it = p.item, L = p.layer;
      if (!it.label || L.noLabel || !(it.always || L.always || view.mpp < (L.labelMpp ?? 16))) continue;
      const sub = it.sub && view.mpp < (L.subMpp ?? 6) ? it.sub : '';
      const tw = Math.max(measure(it.label, font), sub ? measure(sub, subFont) : 0) + 6, th = sub ? 28 : 15;
      const R2 = p.r, spots = [[p.px - tw / 2, p.py + R2 + 3], [p.px + R2 + 4, p.py - th / 2], [p.px - tw / 2, p.py - R2 * 1.4 - 3 - th], [p.px - R2 - 4 - tw, p.py - th / 2]];
      for (const [x0, y0] of spots) {
        const b = [x0, y0, x0 + tw, y0 + th];
        if (b[0] < 2 || b[1] < 2 || b[2] > w - 2 || b[3] > h - 2 || hit(b)) continue;
        p.label = { text: it.label, sub, x: x0 + tw / 2, y: y0, w: tw, h: th, box: b };
        taken.push(b); out.labels++;
        break;
      }
    }
  }
  // what the realm's own names keep out of (they are drawn under the pins)
  for (const p of out.pins) { out.boxes.push([p.px - p.r - 2, p.py - p.r * 1.4 - 2, p.px + p.r + 2, p.py + p.r * 1.2 + 2]); if (p.label) out.boxes.push(p.label.box); }
  return out;
}

/** The pin (then a line, then an area) under (px, py): the same numbers the drawing used. */
export function hitTest(plan, px, py, slop = 10) {
  let best = null, bd = Infinity;
  for (const p of plan.pins) { const d = Math.hypot(p.px - px, p.py - py); if (d <= p.r + slop && d < bd) { bd = d; best = { layer: p.layer, item: p.item, kind: 'pin', px: p.px, py: p.py }; } }
  if (best) return best;
  for (const l of plan.lines) {
    for (let i = 1; i < l.pts.length; i++) {
      const d = segDist(px, py, l.pts[i - 1], l.pts[i]);
      if (d <= 6 + slop / 2 && d < bd) { bd = d; best = { layer: l.layer, item: l.item, kind: 'line', px, py }; }
    }
  }
  if (best) return best;
  for (const a of plan.areas) { const d = Math.hypot(a.px - px, a.py - py); if (d <= a.r && d < bd) { bd = d; best = { layer: a.layer, item: a.item, kind: 'area', px: a.px, py: a.py }; } }
  return best;
}
function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

// ------------------------------------------------------------------ drawing
export function shapePath(ctx, shape, x, y, r) {
  ctx.beginPath();
  if (shape === 'square') ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else if (shape === 'diamond') { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.1, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r * 1.1, y); ctx.closePath(); }
  else if (shape === 'triangle') { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.2, y + r * 0.9); ctx.lineTo(x - r * 1.2, y + r * 0.9); ctx.closePath(); }
  else if (shape === 'drop') { ctx.moveTo(x, y - r * 1.4); ctx.quadraticCurveTo(x + r * 1.25, y, x, y + r); ctx.quadraticCurveTo(x - r * 1.25, y, x, y - r * 1.4); ctx.closePath(); }
  else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.55 : r * 1.35; (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
  else if (shape === 'hex') { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); } ctx.closePath(); }
  else if (shape === 'flag') { ctx.moveTo(x - r * 0.8, y + r * 1.2); ctx.lineTo(x - r * 0.8, y - r * 1.3); ctx.lineTo(x + r * 1.1, y - r * 0.75); ctx.lineTo(x - r * 0.8, y - r * 0.1); ctx.closePath(); }
  else ctx.arc(x, y, r, 0, Math.PI * 2);
}
export function drawShape(ctx, shape, x, y, r, fill, edge = INK, lw = 2.2) {
  shapePath(ctx, shape, x, y, r);
  ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.strokeStyle = edge; ctx.stroke();
}
const alpha = (hex, a) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
};
/** The areas and lines (under the realm's names). */
export function drawUnder(ctx, plan, { mini = false } = {}) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const a of plan.areas) {
    ctx.beginPath(); ctx.arc(a.px, a.py, a.r, 0, Math.PI * 2);
    ctx.fillStyle = alpha(a.colour, mini ? 0.26 : 0.22); ctx.fill();
    ctx.setLineDash(mini ? [4, 3] : [8, 5]); ctx.lineWidth = mini ? 1.4 : 2; ctx.strokeStyle = alpha(a.colour, 0.95); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const l of plan.lines) {
    if (l.pts.length < 2) continue;
    ctx.beginPath(); l.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.setLineDash(l.dashed ? [10, 7] : []);
    ctx.lineWidth = mini ? 4 : 6; ctx.strokeStyle = 'rgba(246, 239, 220, .85)'; ctx.stroke();
    ctx.lineWidth = mini ? 2 : 3; ctx.strokeStyle = l.colour; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}
/** The pins, dots and labels (over the realm's names). focus: the item the crosshair / controller is on (a ring). */
export function drawOver(ctx, plan, { mini = false, focus = null, font = '700 12px system-ui, sans-serif', subFont = '500 11px system-ui, sans-serif' } = {}) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  for (const d of plan.dots) { ctx.beginPath(); ctx.arc(d.px, d.py, mini ? 1.6 : 2.6, 0, Math.PI * 2); ctx.fillStyle = d.colour; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke(); }
  for (const p of plan.pins) {
    if (p.rim !== undefined) {
      // an arrow on the corner map's rim pointing where it is
      ctx.save(); ctx.translate(p.px, p.py); ctx.rotate(p.rim);
      ctx.beginPath(); ctx.moveTo(p.r + 3, 0); ctx.lineTo(-p.r, -p.r); ctx.lineTo(-p.r * 0.4, 0); ctx.lineTo(-p.r, p.r); ctx.closePath();
      ctx.fillStyle = p.colour; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
      continue;
    }
    if (focus && focus === p.item) { ctx.beginPath(); ctx.arc(p.px, p.py, p.r + 7, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255, 210, 122, .95)'; ctx.stroke(); }
    drawShape(ctx, p.shape, p.px, p.py, p.r, p.colour, INK, mini ? 1.6 : 2.2);
  }
  if (!mini) {
    for (const p of plan.pins) {
      const L = p.label; if (!L) continue;
      ctx.font = font; ctx.lineWidth = 3.5; ctx.strokeStyle = HALO; ctx.strokeText(L.text, L.x, L.y + 1); ctx.fillStyle = LABEL_INK; ctx.fillText(L.text, L.x, L.y + 1);
      if (L.sub) { ctx.font = subFont; ctx.strokeText(L.sub, L.x, L.y + 15); ctx.fillStyle = '#5a4128'; ctx.fillText(L.sub, L.x, L.y + 15); }
    }
    ctx.textBaseline = 'middle';
    for (const l of [...plan.lines, ...plan.areas]) {
      if (!l.labelAt) continue;
      const [x, y, tw] = l.labelAt;
      ctx.fillStyle = 'rgba(246, 239, 220, .92)'; ctx.strokeStyle = l.colour; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - tw / 2, y - 8, tw, 16, 6) : ctx.rect(x - tw / 2, y - 8, tw, 16); ctx.fill(); ctx.stroke();
      ctx.font = subFont; ctx.fillStyle = LABEL_INK; ctx.fillText(l.item.label, x, y + 0.5);
    }
  }
  ctx.restore();
}
/** A small picture of a chip's shape in its colour (SVG markup, for the chips and the pin editor). */
export function shapeSvg(shape, colour, size = 16) {
  const c = size / 2, r = size * 0.32;
  const P = {
    circle: `<circle cx="${c}" cy="${c}" r="${r}"/>`,
    square: `<rect x="${c - r * 0.9}" y="${c - r * 0.9}" width="${r * 1.8}" height="${r * 1.8}"/>`,
    diamond: `<path d="M${c} ${c - r * 1.3}L${c + r * 1.1} ${c}L${c} ${c + r * 1.3}L${c - r * 1.1} ${c}Z"/>`,
    triangle: `<path d="M${c} ${c - r * 1.3}L${c + r * 1.2} ${c + r * 0.9}L${c - r * 1.2} ${c + r * 0.9}Z"/>`,
    star: `<path d="${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.55 : r * 1.35; return `${i ? 'L' : 'M'}${(c + Math.cos(a) * rr).toFixed(1)} ${(c + Math.sin(a) * rr).toFixed(1)}`; }).join('')}Z"/>`,
    hex: `<path d="${Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + i * Math.PI / 3; return `${i ? 'L' : 'M'}${(c + Math.cos(a) * r * 1.15).toFixed(1)} ${(c + Math.sin(a) * r * 1.15).toFixed(1)}`; }).join('')}Z"/>`,
    drop: `<path d="M${c} ${c - r * 1.4}Q${c + r * 1.25} ${c} ${c} ${c + r}Q${c - r * 1.25} ${c} ${c} ${c - r * 1.4}Z"/>`,
    flag: `<path d="M${c - r * 0.8} ${c + r * 1.2}L${c - r * 0.8} ${c - r * 1.3}L${c + r * 1.1} ${c - r * 0.75}L${c - r * 0.8} ${c - r * 0.1}Z"/>`,
    line: `<path d="M${size * 0.12} ${size * 0.7}L${size * 0.45} ${size * 0.35}L${size * 0.88} ${size * 0.5}" fill="none" stroke="${colour}" stroke-width="3"/>`,
    area: `<circle cx="${c}" cy="${c}" r="${r * 1.35}" fill-opacity=".35" stroke-dasharray="3 2"/>`,
    road: `<path d="M${size * 0.1} ${size * 0.75}C${size * 0.4} ${size * 0.7} ${size * 0.5} ${size * 0.3} ${size * 0.9} ${size * 0.25}" fill="none" stroke="#5a3c26" stroke-width="5"/><path d="M${size * 0.1} ${size * 0.75}C${size * 0.4} ${size * 0.7} ${size * 0.5} ${size * 0.3} ${size * 0.9} ${size * 0.25}" fill="none" stroke="${colour}" stroke-width="3"/>`,
  };
  const inner = P[shape] || P.circle;
  return `<svg class="rk-shape" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><g fill="${colour}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round">${inner}</g></svg>`;
}
