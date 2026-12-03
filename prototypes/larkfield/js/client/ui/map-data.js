// The painted map's pure parts (PLAN §3.12; lessons rule 69): ONE world → picture function shared by the painter and
// every pin, the fit box (Wyrmroad map.js fit(): min(fw / W, fh / H), centred) that the canvas AND the pins sit in, the
// places the map names and pins (shops lit when open, buyers, landmarks), opening hours in words, who you know is there
// now, and the project numbers on the wax seals. No DOM; node tests check pin centres against the drawing.
//
//   worldToPx(bounds, size)            → { s, W, H, toPx(x, z) → [px, py] }     (the picture's own pixels)
//   fitBox(fw, fh, W, H, zoom, pan)    → { s, ox, oy, toScreen(px, py), fromScreen(sx, sy), pan }  (zoom 1..4, pan clamped)
//   mapPlaces(world, data)             → [{ id, kind: shop|buyer|place|farm, name, what, at: [x, z], shop?, buys? }]
//   mapLabels(world)                   → [{ text, at, size: 1|2|3, minZoom }]
//   openWords(hours, clock)            → { open, text }
import { shopName, hourText, plain, itemName } from './names.js';

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
// the town projects' numbers (PLAN §2.16 table) — the numeral pressed into each seal
const PROJECT_NO = { mill_road: 1, saturday_market: 2, radio_mast: 3, river_bridge: 4, flower_clock: 5, kettle_kitchen: 6, glasshouse: 7, rail_halt: 8, creamery: 9,
  school_bus: 10, library_shelf: 11, fire_lookout: 12, street_lamps: 13, upper_road: 14, lake_ferry: 15, market_hall: 16, dance_hall: 17, crier_press: 18, animal_clinic: 19, glasshouse_bay2: 20, valley_fair: 21 };
export const projectNo = id => PROJECT_NO[id] || 0;
export const ZOOM_MIN = 1, ZOOM_MAX = 4;

export function worldToPx(B = { minX: -1280, maxX: 1280, minZ: -1280, maxZ: 1280 }, size = 2048) {
  const wm = B.maxX - B.minX, hm = B.maxZ - B.minZ, s = size / Math.max(wm, hm);
  return { s, W: Math.round(wm * s), H: Math.round(hm * s), toPx: (x, z) => [(x - B.minX) * s, (z - B.minZ) * s], fromPx: (px, py) => [px / s + B.minX, py / s + B.minZ] };
}

/** The one box the picture and the pins share: fitted (contain), centred, zoomed, panned and clamped to the frame. */
export function fitBox(fw, fh, W, H, zoom = 1, pan = [0, 0]) {
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom || 1));
  const s = Math.min(fw / W, fh / H) * z;
  const w = W * s, h = H * s;
  // pan is the offset of the picture's centre from the frame's centre, in screen px; clamped so no gap opens at a side
  const mx = Math.max(0, (w - fw) / 2), my = Math.max(0, (h - fh) / 2);
  const p = [Math.max(-mx, Math.min(mx, pan[0] || 0)), Math.max(-my, Math.min(my, pan[1] || 0))];
  const ox = (fw - w) / 2 + p[0], oy = (fh - h) / 2 + p[1];
  return { s, z, ox, oy, pan: p, w, h, toScreen: (px, py) => [ox + px * s, oy + py * s], fromScreen: (sx, sy) => [(sx - ox) / s, (sy - oy) / s] };
}

/** Zoom about a screen point (the cursor, the pinch middle, the frame centre) so that point stays put. */
export function zoomAbout(fw, fh, W, H, box, newZoom, sx, sy) {
  const [px, py] = box.fromScreen(sx, sy);
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, newZoom));
  const s = Math.min(fw / W, fh / H) * z;
  // want: ox' + px * s = sx  →  ox' = sx − px s;  pan = ox' − (fw − W s) / 2
  return fitBox(fw, fh, W, H, z, [sx - px * s - (fw - W * s) / 2, sy - py * s - (fh - H * s) / 2]);
}

const WD = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** Opening hours in words, from shops.json hours and the clock: "Open till 17:00", "Closed · opens 7:00", "Closed today". */
export function openWords(hours, clock) {
  if (!hours || !clock) return { open: null, text: '' };
  const wd = clock.weekday || WD[((clock.day || 1) - 1) % 7];
  const h = ((clock.minute || 0) % 1440) / 60;
  const days = hours.days || WD;
  const close = hours.short?.[wd] ?? hours.close, late = hours.late?.[wd];
  if (!days.includes(wd)) return { open: false, text: 'Closed today' };
  if (h >= hours.open && h < close) return { open: true, text: `Open till ${hourText(close)}` };
  if (late && h >= late[0] && h < late[1]) return { open: true, text: `Open till ${hourText(late[1])}` };
  if (h < hours.open) return { open: false, text: `Closed · opens ${hourText(hours.open)}` };
  if (late && h < late[0]) return { open: false, text: `Closed · opens again ${hourText(late[0])}` };
  return { open: false, text: 'Closed for the day' };
}

const SHOP_WHAT = { general: 'Pantry staples, worms, chests and odds and ends', feed_seed: 'Seeds, feed and fertiliser', pens: 'Farm animals and the rescue corner', pikes: 'Tool upgrades, sprinklers and vehicles',
  yard: 'Farm buildings and house upgrades', nursery: 'Flower seeds, bouquets and saplings', tackle: 'Rods, bait and lures', tailor: 'Clothes and mending', kettle: 'Meals that last the day',
  bakery: 'Bread, pies and cakes', inn: 'Suppers, cider and cocoa', sawmill: 'Saplings; buys logs and firewood', market: 'The Saturday market', creamery: 'Cheese, butter and cream', halt: 'The rare seed shelf and the city trains' };

/** Buys line for a shop: its buys tags in words ("crops", "logs and firewood"). */
export function buysWords(shop) {
  const tags = shop?.buys?.tags || [];
  if (!tags.length) return '';
  if (tags.includes('any')) return 'Buys anything at the bin price';
  const w = tags.map(t => ({ crop: 'crops', fish: 'fish', log: 'logs', firewood: 'firewood', milk: 'milk', flower: 'flowers', wool: 'wool', animal: 'animals' }[t] || plain(t).toLowerCase()));
  const mul = shop.buys.mul && shop.buys.mul !== 1 ? ` (${Math.round((shop.buys.mul - 1) * 100) > 0 ? '+' : ''}${Math.round((shop.buys.mul - 1) * 100)}% on the bin)` : '';
  return `Buys ${w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w.at(-1) : w[0]}${mul}`;
}

/** Every pin-able place: the shops (door from map.json shopDoors by lot, else places.json), buyers, landmarks, your farm. */
export function mapPlaces(world, data = {}) {
  const map = world.map || {}, places = world.places || {}, out = [];
  const doors = Object.entries(map.shopDoors || {});
  const used = new Set();
  for (const [id, sh] of Object.entries(data.shops || {})) {
    if (id.startsWith('_')) continue;
    const door = doors.find(([k, d]) => d.lot === sh.lot && !used.has(k)) || doors.find(([k]) => k === id) || null;
    let at = door?.[1]?.at || places[id]?.at || null;
    if (!at && sh.lot) { const p = Object.values(places).find(q => q.lot === sh.lot); at = p?.at || null; }
    if (!at && sh.lot && map.settlements) { const t = Object.values(world.towns || {}).flatMap(x => x?.houses || []).find(hh => hh.id === sh.lot); at = t?.door || t?.at || null; }
    if (!at) continue;
    if (door) used.add(door[0]);
    out.push({ id, kind: sh.buys ? 'buyer' : 'shop', shop: true, name: sh.name || shopName(id), what: SHOP_WHAT[id] || '', buys: buysWords(sh), hours: sh.hours, keeper: sh.keeper, at: [at[0], at.length > 2 ? at[2] : at[1]] });
  }
  for (const [id, p] of Object.entries(map.places || {})) {
    if (out.some(o => o.id === id) || !p.at) continue;
    if (p.kind === 'water' || p.kind === 'area') continue;          // those are names (mapLabels), not pins
    out.push({ id, kind: p.kind === 'farm' ? 'farm' : 'place', name: p.name, what: { farm: 'A farm', town: 'The town', building: 'A building', hill: 'A hill' }[p.kind] || '', at: p.at });
  }
  return out;
}

/** The names on the map (page text in the scaled box): big ones always, small ones when zoomed in. */
export function mapLabels(world) {
  const map = world.map || {}, brief = world.brief || {}, out = [];
  for (const [id, p] of Object.entries(brief.places || map.places || {})) {
    if (id.startsWith('_') || !p.at) continue;
    const size = p.kind === 'town' ? 3 : p.kind === 'area' || p.kind === 'water' ? 2 : 1;
    out.push({ id, text: p.name, at: p.at, size, minZoom: size >= 2 ? 1 : 2, kind: p.kind });
  }
  for (const l of map.lakes || brief.lakes || []) if (!out.some(o => o.text === l.name)) out.push({ id: l.id, text: l.name, at: l.at, size: l.radius[0] > 100 ? 2 : 1, minZoom: l.radius[0] > 100 ? 1 : 2.5, kind: 'water' });
  for (const h of brief.hills || []) if (!out.some(o => o.text === h.name)) out.push({ id: h.id, text: h.name, at: [h.at[0], h.at[1] + h.radius * 0.35], size: 1, minZoom: 1.5, kind: 'hill' });
  for (const rv of map.rivers || []) { const p = rv.pts[Math.floor(rv.pts.length * 0.3)]; out.push({ id: rv.id, text: rv.name, at: [p[0] + 26, p[1]], size: 1, minZoom: 1.5, kind: 'water' }); }
  return out;
}

export { itemName };

/** Pins closer than `r` screen px join one numbered cluster (greedy, in the given order). pts: [{ id, sx, sy }]. */
export function clusterPins(pts, r = 30) {
  const out = [];
  for (const p of pts) {
    const c = out.find(k => Math.hypot(k.sx - p.sx, k.sy - p.sy) < r);
    if (c) { c.ids.push(p.id); c.sx = (c.sx * (c.ids.length - 1) + p.sx) / c.ids.length; c.sy = (c.sy * (c.ids.length - 1) + p.sy) / c.ids.length; }
    else out.push({ ids: [p.id], sx: p.sx, sy: p.sy });
  }
  return out;
}

// ---------------------------------------------------------------- pins and names on screen (lessons rules 15 + 69)
// Both work in "stage-screen" px: a picture pixel times the box scale (px * s), the pan left out — what sits under what
// does not change when the map slides. Pin sizes are the CSS dots (css/map.css), names are measured (or estimated).

/** Radius on screen of each pin's dot (css/map.css widths / 2, the 2 px ink ring included). */
export const PIN_R = { place: 14, farm: 14, vehicle: 15, me: 15, seal: 21, cluster: 19, default: 17 };
export const pinR = pin => PIN_R[pin] || PIN_R.default;
const CLUSTERED = new Set(['shop', 'buyer', 'place', 'farm']);

/** The pins as drawn at scale s: close shops / places merge into one numbered cluster (the selected one never does).
 *  all: [{ id, kind, pin, px, py }] → [{ id, ids?, pin, sx, sy, r }] */
export function visiblePins(all, s, sel = null, clusterR = 34) {
  const pts = all.filter(p => CLUSTERED.has(p.kind) && p.id !== sel).map(p => ({ id: p.id, sx: p.px * s, sy: p.py * s }));
  const groups = clusterPins(pts, clusterR), hide = new Set(), out = [];
  for (const g of groups) if (g.ids.length > 1) { g.ids.forEach(id => hide.add(id)); out.push({ id: 'cluster:' + g.ids.join(','), ids: g.ids, pin: 'cluster', sx: g.sx, sy: g.sy, r: PIN_R.cluster }); }
  for (const p of all) if (!hide.has(p.id)) out.push({ id: p.id, pin: p.pin || p.kind, sx: p.px * s, sy: p.py * s, r: pinR(p.pin || p.kind) });
  return out;
}

/** A name's size on screen when it cannot be measured (css/map.css fonts: 14 / 17 / 22 px, the town name in capitals). */
export function labelSize(text, size = 1) {
  const fs = size === 3 ? 22 : size === 2 ? 17 : 14;
  const per = size === 3 ? 0.78 : 0.56;   // the serif's average advance (capitals + 0.06 em spacing for the town)
  return { w: Math.ceil(String(text).length * fs * per) + 6, h: Math.ceil(fs * 1.15) + 4 };
}

const GAP = 3;
/** Where each name goes: bigger names first (towns and water before areas of the same size); each tries its spot (centred on its place, or under its own pin), then
 *  below / above / right / left of the anchor, clear of every pin and every name already placed; if no spot is clear it
 *  is hidden. labels: [{ id, sx, sy, w, h, size, minZoom, own? }] (own = the name belongs to a pin at its anchor),
 *  pins: visiblePins(...) → [{ id, ids?, dx, dy, hidden, rect }] in the labels' order. */
export function placeLabels(labels, pins, zoom = 1) {
  const kept = [], res = new Map();
  const rank = l => (l.size || 1) * 2 + (l.kind === 'water' || l.kind === 'town' ? 1 : 0);   // a lake's name before a shore's
  const order = labels.map((l, i) => ({ l, i })).sort((a, b) => rank(b.l) - rank(a.l) || a.i - b.i);
  for (const { l } of order) {
    if (zoom + 1e-9 < (l.minZoom || 1)) { res.set(l, { id: l.id, hidden: true, dx: 0, dy: 0 }); continue; }
    const own = l.own ? Math.max(PIN_R.place, ...pins.filter(p => Math.hypot(p.sx - l.sx, p.sy - l.sy) < 2).map(p => p.r)) : 0;
    const r = own || 14;
    const v = r + GAP + l.h / 2, hz = r + GAP + l.w / 2, n = l.w / 3;
    // the nearest spots first; then a step further out and nudged sideways — never more than ~2 name heights away
    const near = [[0, v], [0, -v], [hz, 0], [-hz, 0]];
    const far = [[0, v + l.h * 0.6], [0, -v - l.h * 0.6], [n, v], [-n, v], [n, -v], [-n, -v], [0, v + l.h * 1.2], [0, -v - l.h * 1.2], [n, v + l.h * 0.6], [-n, v + l.h * 0.6]];
    const spots = own ? [...near, ...far] : [[0, 0], ...near, ...far];
    let done = null;
    for (const [dx, dy] of spots) {
      const rect = { x0: l.sx + dx - l.w / 2, x1: l.sx + dx + l.w / 2, y0: l.sy + dy - l.h / 2, y1: l.sy + dy + l.h / 2 };
      if (pins.some(p => circleHitsRect(p, rect)) || kept.some(k => rectsHit(k, rect))) continue;
      done = { id: l.id, hidden: false, dx, dy, rect }; break;
    }
    if (done) kept.push(done.rect);
    res.set(l, done || { id: l.id, hidden: true, dx: 0, dy: 0 });
  }
  return labels.map(l => res.get(l));
}
export function circleHitsRect(p, r, pad = GAP) {
  const cx = Math.max(r.x0, Math.min(p.sx, r.x1)), cy = Math.max(r.y0, Math.min(p.sy, r.y1));
  return Math.hypot(p.sx - cx, p.sy - cy) < p.r + pad;
}
export const rectsHit = (a, b, pad = 2) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
