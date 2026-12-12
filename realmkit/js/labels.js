// Realm Kit W4 — where the map's names go: few, never on top of each other, readable on any ground.
// Pure (no DOM): the page measures text with its canvas, Node (the tests) with an estimate.
//
//   labelItems(realm) → items          the names worth showing, each with its kind, importance and shape:
//        { id, kind, text, x, z, prio, style, size?, marker?, line? (rivers: [[x, z]…]), axis? (ranges: angle), r? (m) }
//   placeLabels(items, { size, mpp, measure, isWater, cap? }) → { labels, markers }
//        mpp      metres a screen pixel at this zoom; the font stays the same size on screen, so at a far zoom a name
//                 covers more ground and fewer fit
//        measure  (text, style) → width in pixels
//        isWater  (x, z) → true on the sea or a lake (land names keep off the water, lake names keep on it)
//      labels: [{ id, kind, text, style, x, z (middle, metres), ang (radians), w, h (pixels), prio }]
//      markers: [{ id, kind, x, z, r (pixels) }] — harbours, summits, falls… drawn as small signs
//
// How (mewo2's "Generating fantasy maps", docs/realmkit-research.md §1, §6): the most important names first; each tries
// a handful of spots (beside its sign, round the middle of its land, along its river) and takes the one with the
// lowest penalty — over water (or land, for a lake), near the map's edge, over a sign, a bent river under it, a less
// natural spot — and never one that overlaps a name already placed or leaves the map. Names that cannot find a
// place are left out. Which names are even tried depends on the zoom: a land only when its name fits inside it,
// a river only when enough of it shows, lakes, harbours and summits only closer in. Same items + zoom → the same
// labels (no randomness; ties broken by id).

export const STYLES = Object.freeze({
  land: { font: '600 13px Georgia, "Times New Roman", serif', caps: true, spacing: 1.6, ink: '#3e2c1c', halo: 'rgba(250, 244, 228, 0.93)', haloW: 4, size: 13 },
  range: { font: '700 12px Georgia, "Times New Roman", serif', caps: true, spacing: 3, ink: '#4b3026', halo: 'rgba(250, 244, 232, 0.93)', haloW: 4, size: 12 },
  river: { font: 'italic 600 12px Georgia, "Times New Roman", serif', ink: '#174a72', halo: 'rgba(230, 244, 250, 0.92)', haloW: 3.5, size: 12 },
  lake: { font: 'italic 600 12px Georgia, "Times New Roman", serif', ink: '#174a72', halo: 'rgba(230, 244, 250, 0.92)', haloW: 3.5, size: 12 },
  place: { font: '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif', ink: '#3e2c1c', halo: 'rgba(250, 244, 228, 0.93)', haloW: 3.5, size: 11.5 },
  town: { font: '700 12px system-ui, -apple-system, "Segoe UI", sans-serif', ink: '#4a2c18', halo: 'rgba(250, 244, 228, 0.95)', haloW: 4, size: 12 },
  harbour: { font: '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif', ink: '#174a72', halo: 'rgba(230, 244, 250, 0.93)', haloW: 3.5, size: 11.5 },
});
/** An estimate of a name's width (Node, tests): the page measures with its canvas instead. */
export function estimateWidth(text, style) {
  const s = STYLES[style] || STYLES.place, t = s.caps ? text.toUpperCase() : text;
  return t.length * s.size * (s.caps ? 0.68 : 0.53) + (s.spacing || 0) * t.length;
}

// signs and names shown only from this close (metres a pixel at most)
// W3 / S3: towns by their preset (a market town from ~60 m a pixel, a farmstead only close in)
const TOWN_CLOSE = { 'market-town': 60, 'farming-village': 32, 'frontier-outpost': 26, 'frontier-camp': 26, 'frontier-town': 32, farmstead: 9 };
const TOWN_PRIO = { 'market-town': 560, 'farming-village': 470, 'frontier-outpost': 430, 'frontier-camp': 430, 'frontier-town': 470, farmstead: 250 };
const CLOSE = { harbour: 26, volcano: 30, summit: 13, waterfall: 9, pass: 9, oasis: 14, saltflat: 18, lake: 40, delta: 22 };
const PRIO = { land: 1000, river: 700, lake: 600, harbour: 520, volcano: 450, summit: 400, delta: 380, oasis: 360, saltflat: 340, waterfall: 320, pass: 300 };

/** The names worth showing, from a realm's named places and rivers. */
export function labelItems(realm) {
  const items = [];
  const L = realm.L, seeds = L?.seeds || [];
  for (const f of realm.features) {
    if (!f.name) continue;
    if (f.kind === 'land') {
      const km2 = f.size, r = Math.sqrt(km2 * 1e6 / Math.PI);
      const range = f.province === 'alpine' || /Range$/.test(f.name);
      // the land's long axis (its regions' spread): ranges are named along their length
      let axis = 0, stretch = 1;
      const pts = (f.regions || []).map(id => seeds[id]).filter(Boolean);
      if (pts.length > 2) {
        let mx = 0, mz = 0; for (const p of pts) { mx += p.x; mz += p.z; } mx /= pts.length; mz /= pts.length;
        let xx = 0, zz = 0, xz = 0; for (const p of pts) { xx += (p.x - mx) ** 2; zz += (p.z - mz) ** 2; xz += (p.x - mx) * (p.z - mz); }
        axis = 0.5 * Math.atan2(2 * xz, xx - zz);
        const tr = xx + zz, det = xx * zz - xz * xz, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
        stretch = Math.sqrt(l1 / Math.max(1, l2));
      }
      if (axis > Math.PI / 2) axis -= Math.PI; if (axis < -Math.PI / 2) axis += Math.PI;
      const ang = range && stretch > 1.6 ? Math.max(-0.6, Math.min(0.6, axis)) : 0;
      // other spots inside the land (its regions' middles, nearest the land's middle first): a coast's name can
      // move along its coast instead of out to sea
      const spots = pts.map(p => [p.x, p.z]).sort((a, b) => Math.hypot(a[0] - f.x, a[1] - f.z) - Math.hypot(b[0] - f.x, b[1] - f.z)).slice(0, 8);
      items.push({ id: f.id, kind: 'land', text: f.name, x: f.x, z: f.z, r, prio: PRIO.land + km2, style: range ? 'range' : 'land', ang, spots });
    } else if (f.kind === 'river') {
      const line = realm.water.rivers.filter(r => r.reach === f.reach).sort((a, b) => a.i0 - b.i0).flatMap(r => r.pts.map(p => [p.x, p.z]));
      if (line.length < 2) continue;
      items.push({ id: f.id, kind: 'river', text: f.name, x: f.x, z: f.z, line, prio: PRIO.river + Math.min(299, f.size), style: 'river', w: f.size });
    } else if (f.kind === 'lake') {
      const area = f.size * 1e4;
      items.push({ id: f.id, kind: 'lake', text: f.name, x: f.x, z: f.z, r: Math.sqrt(area / Math.PI), prio: PRIO.lake + Math.min(99, area / 1e6 * 10), style: 'lake' });
    } else if (f.kind === 'town') {
      items.push({ id: f.id, kind: 'town', text: f.name, x: f.x, z: f.z, prio: TOWN_PRIO[f.preset] ?? 250, style: f.preset === 'farmstead' ? 'place' : 'town', marker: true, close: TOWN_CLOSE[f.preset] ?? 9, preset: f.preset });
    } else if (PRIO[f.kind]) {
      items.push({ id: f.id, kind: f.kind, text: f.name, x: f.x, z: f.z, prio: PRIO[f.kind] + Math.min(49, (f.size || 0) / 100), style: f.kind === 'harbour' ? 'harbour' : 'place', marker: true });
    }
  }
  return items;
}

// ---------------------------------------------------------------- geometry: rotated boxes (in pixels)
function corners(cx, cy, w, h, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hh = h / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c]);
}
function aabb(P) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of P) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }
/** Two convex quads overlap (separating axes). */
export function quadsOverlap(A, B) {
  for (const Q of [A, B]) for (let k = 0; k < 4; k++) {
    const [x1, y1] = Q[k], [x2, y2] = Q[(k + 1) % 4], nx = y2 - y1, ny = x1 - x2;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const p = x * nx + y * ny; if (p < a0) a0 = p; if (p > a1) a1 = p; }
    for (const [x, y] of B) { const p = x * nx + y * ny; if (p < b0) b0 = p; if (p > b1) b1 = p; }
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}

/** A coarse grid of placed boxes for quick overlap checks. */
function boxGrid(cell = 64) {
  const m = new Map(), key = (i, j) => i * 100003 + j;
  return {
    add(item) { const [x0, y0, x1, y1] = item.bb; for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) { const k = key(i, j); let a = m.get(k); if (!a) m.set(k, a = []); a.push(item); } },
    near(bb) { const out = new Set(); for (let j = Math.floor(bb[1] / cell); j <= Math.floor(bb[3] / cell); j++) for (let i = Math.floor(bb[0] / cell); i <= Math.floor(bb[2] / cell); i++) for (const it of m.get(key(i, j)) || []) out.add(it); return out; },
  };
}

const MARKER_R = 6;
/** Place the names for one zoom (see the top of the file). */
//        scale    the names smaller on a small map (the panel's map, the minimap): 0.8 → 80 % size
export function placeLabels(items, { size, mpp, measure = estimateWidth, isWater = () => false, cap = Infinity, pad = 4, scale = 1 } = {}) {
  const W = size / mpp;                         // the whole map in pixels at this zoom
  const px = v => v / mpp;
  const order = [...items].sort((a, b) => b.prio - a.prio || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // the signs first: harbours, summits, falls… shown from their zoom on; names keep off them
  const markers = [];
  const mgrid = boxGrid();
  for (const it of order) {
    if (!it.marker || mpp > (it.close ?? CLOSE[it.kind] ?? 10)) continue;
    const x = px(it.x), y = px(it.z);
    if (x < MARKER_R || y < MARKER_R || x > W - MARKER_R || y > W - MARKER_R) continue;
    const bb = [x - MARKER_R, y - MARKER_R, x + MARKER_R, y + MARKER_R];
    // signs too close to a sign already shown are left out (the more important one stays)
    if ([...mgrid.near(bb)].some(o => Math.hypot(o.x - x, o.y - y) < MARKER_R * 2.4)) continue;
    const mk = { id: it.id, kind: it.kind, x, y, bb, q: corners(x, y, MARKER_R * 2, MARKER_R * 2, 0) };
    markers.push(mk); mgrid.add(mk);
  }
  const shown = new Set(markers.map(m => m.id));
  const grid = boxGrid();
  const labels = [];
  const waterShare = q => {
    // nine points across the box
    let n = 0; const [a, b, c, d] = q;
    for (let v = 0; v <= 2; v++) for (let u = 0; u <= 2; u++) {
      const fu = u / 2, fv = v / 2;
      const x = (a[0] * (1 - fu) + b[0] * fu) * (1 - fv) + (d[0] * (1 - fu) + c[0] * fu) * fv;
      const y = (a[1] * (1 - fu) + b[1] * fu) * (1 - fv) + (d[1] * (1 - fu) + c[1] * fu) * fv;
      if (isWater(x * mpp, y * mpp)) n++;
    }
    return n / 9;
  };
  for (const it of order) {
    if (labels.length >= cap) break;
    const st = STYLES[it.style] || STYLES.place;
    const w = measure(it.text, it.style) * scale + 2, h = st.size * 1.3 * scale;
    const cands = [];          // [cx, cy, ang, penalty]
    if (it.kind === 'land') {
      // only when the name fits inside its land (a far zoom shows the big lands' names, a near zoom every land's)
      if (w * mpp > it.r * 2.2 || mpp < 1.2) continue;
      const x = px(it.x), y = px(it.z), dy = h * 1.1, dx = w * 0.3;
      [[0, 0], [0, -dy], [0, dy], [-dx, 0], [dx, 0], [0, -2 * dy], [0, 2 * dy], [-dx, -dy], [dx, dy]].forEach(([u, v], k) => cands.push([x + u, y + v, it.ang || 0, k * 0.25]));
      (it.spots || []).forEach(([sx, sz], k) => cands.push([px(sx), px(sz), it.ang || 0, 1.2 + k * 0.3]));
    } else if (it.kind === 'river') {
      // enough of the river on screen for its name 2½ times over
      const L = it.line;
      let len = 0; for (let k = 1; k < L.length; k++) len += Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]);
      if (len / mpp < w * 2.5) continue;
      const lineW = Math.max(it.w / mpp, Math.min(4.5, 0.5 + it.w / 40));
      const cum = [0]; for (let k = 1; k < L.length; k++) cum.push(cum[k - 1] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]));
      const at = s => { let k = 1; while (k < L.length - 1 && cum[k] < s) k++; const t = (s - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]); return [L[k - 1][0] + (L[k][0] - L[k - 1][0]) * t, L[k - 1][1] + (L[k][1] - L[k - 1][1]) * t]; };
      for (const [k, f] of [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8].entries()) {
        const s = len * f, half = w * mpp / 2;
        const a = at(s - half), b = at(s + half), m = at(s);
        let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
        // how far the river strays from the straight line under the name (a bent river reads badly)
        let bend = 0; for (let q = -2; q <= 2; q++) { const p = at(s + half * q / 2); const ex = Math.cos(ang), ez = Math.sin(ang); bend = Math.max(bend, Math.abs((p[0] - m[0]) * -ez + (p[1] - m[1]) * ex) / mpp); }
        const off = lineW / 2 + h / 2 + 2, nx = -Math.sin(ang), ny = Math.cos(ang);
        for (const side of [-1, 1]) cands.push([px(m[0]) + nx * off * side, px(m[1]) + ny * off * side, ang, k * 0.3 + (side > 0 ? 0.2 : 0) + Math.min(4, bend / 4)]);
      }
    } else if (it.kind === 'lake') {
      if (mpp > CLOSE.lake) continue;
      const x = px(it.x), y = px(it.z), rp = px(it.r);
      if (rp * 2 > w * 1.05) [[0, 0], [0, -h], [0, h]].forEach(([u, v], k) => cands.push([x + u, y + v, 0, k * 0.3, 'inside']));
      else if (rp > 3) for (const [k, [u, v]] of [[1, 0], [-1, 0], [0, -1], [0, 1]].entries()) cands.push([x + u * (rp + w / 2 + 3), y + v * (rp + h / 2 + 2), 0, 0.5 + k * 0.3]);
    } else {
      if (!shown.has(it.id)) continue;
      const x = px(it.x), y = px(it.z), g = MARKER_R + 3;
      [[g + w / 2, 0], [-(g + w / 2), 0], [0, -(g + h / 2)], [0, g + h / 2], [g + w / 2, -h * 0.7], [g + w / 2, h * 0.7], [-(g + w / 2), -h * 0.7], [-(g + w / 2), h * 0.7]]
        .forEach(([u, v], k) => cands.push([x + u, y + v, 0, k * 0.3]));
    }
    let best = null;
    for (const [cx, cy, ang, base, where] of cands) {
      const q = corners(cx, cy, w + pad * 2, h + pad, ang), bb = aabb(q);
      if (bb[0] < 2 || bb[1] < 2 || bb[2] > W - 2 || bb[3] > W - 2) continue;              // off the map
      let bad = false;
      for (const o of grid.near(bb)) if (quadsOverlap(q, o.q)) { bad = true; break; }
      if (bad) continue;
      let pen = base;
      for (const o of mgrid.near(bb)) if (o.id !== it.id && quadsOverlap(q, o.q)) pen += 6;    // over a sign
      const ws = waterShare(q);
      if (it.kind === 'land') { if (ws > 0.34) continue; pen += ws * 6; }
      else if (it.kind === 'summit' || it.kind === 'pass' || it.kind === 'volcano' || it.kind === 'oasis' || it.kind === 'saltflat' || it.kind === 'town') pen += ws * 4;
      else if (where === 'inside') pen += (1 - ws) * 6;
      const edge = Math.min(bb[0], bb[1], W - bb[2], W - bb[3]);
      if (edge < 14) pen += 1;
      if (!best || pen < best.pen) best = { cx, cy, ang, q, bb, pen };
    }
    if (!best || best.pen > 7) continue;
    const lab = { id: it.id, kind: it.kind, text: it.text, style: it.style, x: best.cx * mpp, z: best.cy * mpp, ang: best.ang, w, h, fs: scale, prio: it.prio, q: best.q, bb: best.bb };
    labels.push(lab); grid.add(lab);
  }
  // markers whose name found no place stay (they still mark the spot)
  return { labels, markers: markers.map(m => ({ id: m.id, kind: m.kind, x: m.x * mpp, z: m.y * mpp, r: MARKER_R })) };
}
