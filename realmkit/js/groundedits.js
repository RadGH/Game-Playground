// Realm Kit — the player edits layer (H4, 2026-12-12, for Farhaul and any later game): flat PADS and graded ROAD
// corridors laid into the generated ground. Pure: no three.js, no DOM — the workers, a game's server and the Node tests
// run it.
//
// ONE height: shape.heightAt carves the edits LAST (after the towns, roads, trails and river channels), so everything
// that reads the ground — the drawn pieces (the lattice), the walker (realm.groundAt), Drive Kit's patch rows, the
// trees, the grass, the rocks and the map — reads the edited ground the same way. With no edits nothing changes (an
// empty list returns h untouched: existing realms stay byte for byte what they were).
//
//   realm.edits                       every realm has one (js/realm.js); the page / createRealmView send it to the workers
//   edits.add(rec) → rec              a pad or a road (normalised: rounded to the centimetre, an id given if none)
//   edits.remove(id) → bool · edits.get(id) · edits.list() · edits.size · edits.version
//   edits.onChange(fn) → off          fn({ type: 'add' | 'remove' | 'load', rec, bounds: [x0, z0, x1, z1] | null })
//   edits.toJSON() / edits.load(json) the whole list ({ format, edits: [rec…] }): a save, a server message
//   edits.carve(h, x, z)              the ground with every edit (shape.heightAt calls it)
//   edits.at(x, z, h, out?)           is (x, z) on an edit? { on, id, kind, core } — on its flat core, or on a bank
//                                     (where the ground was cut or filled: h lies on the bank's line)
//   edits.surfaceAt(x, z)             H5: the surface on an edit's core here (meta.surface: 'dirt' | 'gravel' | 'paved'…;
//                                     'pad' / 'worked' without one) or null — Drive Kit's grip per surface (H6)
//   edits.bounds(rec)                 what an edit can change: its core + EDIT_RULES.reach on every side
//   edits.touches(x0, z0, x1, z1)     does any edit reach into this rectangle?
//   edits.suspend(fn)                 run fn with every edit off (the ground as generated) — how the workers plant the
//                                     trees and lay the rocks as they were, then drop what stands on an edit
//
// Records (small, JSON-safe, the same on every client — sync the list, not the ground):
//   { id, kind: 'pad',  x, z, w, d, yaw, y, meta? }    a flat rectangle w × d (along x, z before the turn yaw) at height y
//   { id, kind: 'road', w, pts: [x, z, y, …], meta? }  a corridor w wide along the points, the centre line at the
//                                                      profile's heights y (flat across), straight between points
//   { id, kind: 'clear', x, z, r, meta? }              H12 (Farhaul's nodes): a round patch kept clear of trees, shrubs,
//                                                      grass and small rocks, its ground NOT moved and its land's own
//                                                      colours kept (meta.surface paints it like a pad); no banks
// Both slope away from the core at 1 : 1.5 (rise : run) to meet the ground: a cut bank where the ground is above the
// core, a fill bank where it is below, out to at most EDIT_RULES.reach metres. `meta` is the game's (surface, owner…).
//
// Planning (reads the ground; a game's tool calls these, then add()s the record):
//   planPad(realm, { x, z, w, d, yaw, y? }) → { rec, ok, reason, cut, fill }       y: halfway between the lowest and
//                                                                                    highest ground under it if not given
//   planRoad(realm, { pts: [[x, z], …], w, grade }) → { rec, ok, reason, cut, fill, grade, length }
//     the profile: the ground along the line (every 2 m) smoothed, the ends on the ground, then relaxed to the grade
//     both ways inside the cut / fill limit (EDIT_RULES.maxCut); kept every 4 m. ok = false (with a reason a player
//     can read) when the limit or the grade cannot both hold.

export const GROUND_EDITS_FORMAT = 'realmkit-ground-edits/1';
export const EDIT_RULES = Object.freeze({
  bank: 1.5,          // run per metre of rise on the banks (1 : 1.5)
  maxCut: 6,          // deepest cut / highest fill under a road's centre line or a pad (m)
  reach: 30,          // a bank reaches at most this far from the core (m)
  grade: 0.16,        // a road's default steepest grade (rise ÷ run; a track's in Realm Kit's own network)
  keep: 4,            // a road's profile kept every 4 m
  smooth: 12,         // ± metres of ground averaged along a road before grading
  on: 0.03,           // a bank point lies within this of the bank's line (m)
});
const CELL = 64;

const r2 = v => Math.round(v * 100) / 100;
const r4 = v => Math.round(v * 1e4) / 1e4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A record as stored: checked, rounded (cm; the turn to 0.1 mrad), only its own keys. */
export function normaliseEdit(r, id) {
  if (!r || (r.kind !== 'pad' && r.kind !== 'road' && r.kind !== 'clear')) throw new Error('realmkit edits: kind must be "pad", "road" or "clear"');
  const out = { id: r.id ?? id, kind: r.kind };
  if (out.id == null) delete out.id; else out.id = String(out.id);
  if (r.kind === 'clear') {
    for (const k of ['x', 'z', 'r']) if (!Number.isFinite(+r[k])) throw new Error('realmkit edits: a clear patch needs x, z, r');
    out.x = r2(+r.x); out.z = r2(+r.z); out.r = Math.max(0.5, r2(+r.r));
  } else if (r.kind === 'pad') {
    for (const k of ['x', 'z', 'w', 'd', 'y']) if (!Number.isFinite(+r[k])) throw new Error('realmkit edits: a pad needs x, z, w, d, y');
    out.x = r2(+r.x); out.z = r2(+r.z); out.w = Math.max(0.5, r2(+r.w)); out.d = Math.max(0.5, r2(+r.d)); out.yaw = r4(+r.yaw || 0); out.y = r2(+r.y);
  } else {
    const p = r.pts || [];
    if (p.length < 6 || p.length % 3) throw new Error('realmkit edits: a road needs pts [x, z, y, …] (two points or more)');
    if (!p.every(v => Number.isFinite(+v))) throw new Error('realmkit edits: a road point is not a number');
    out.w = Math.max(1, r2(+r.w || 4)); out.pts = p.map(v => r2(+v));
  }
  if (r.meta && typeof r.meta === 'object') out.meta = JSON.parse(JSON.stringify(r.meta));
  return out;
}

/** The prepared shape of a record: its box, and how far / at what height a point is from its core. */
function prepare(rec) {
  if (rec.kind === 'clear') {
    // a circle: no height of its own (carve passes it by), no banks (`at` is on it only inside)
    return { rec, clear: true, x0: rec.x - rec.r, z0: rec.z - rec.r, x1: rec.x + rec.r, z1: rec.z + rec.r,
      eval(x, z, o) { o.d = Math.hypot(x - rec.x, z - rec.z) - rec.r; o.y = NaN; } };
  }
  if (rec.kind === 'pad') {
    const c = Math.cos(rec.yaw), s = Math.sin(rec.yaw), hw = rec.w / 2, hd = rec.d / 2;
    const ex = Math.abs(hw * c) + Math.abs(hd * s), ez = Math.abs(hw * s) + Math.abs(hd * c);
    return {
      rec, x0: rec.x - ex, z0: rec.z - ez, x1: rec.x + ex, z1: rec.z + ez,
      // signed distance to the rectangle (< 0 inside), the core's height everywhere
      eval(x, z, o) {
        const dx = x - rec.x, dz = z - rec.z, u = dx * c + dz * s, v = -dx * s + dz * c;
        const qx = Math.abs(u) - hw, qz = Math.abs(v) - hd;
        o.d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); o.y = rec.y;
      },
    };
  }
  const p = rec.pts, n = p.length / 3, hw = rec.w / 2;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 3]); x1 = Math.max(x1, p[i * 3]); z0 = Math.min(z0, p[i * 3 + 1]); z1 = Math.max(z1, p[i * 3 + 1]); }
  return {
    rec, x0: x0 - hw, z0: z0 - hw, x1: x1 + hw, z1: z1 + hw,
    // the nearest point of the centre line (round ends): distance past the half width, the profile's height there
    eval(x, z, o) {
      let bd = Infinity, by = 0;
      for (let i = 0; i < n - 1; i++) {
        const ax = p[i * 3], az = p[i * 3 + 1], dx = p[i * 3 + 3] - ax, dz = p[i * 3 + 4] - az, ll = dx * dx + dz * dz || 1;
        let t = ((x - ax) * dx + (z - az) * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = ax + dx * t - x, pz = az + dz * t - z, d2 = px * px + pz * pz;
        if (d2 < bd) { bd = d2; by = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * t; }
      }
      o.d = Math.sqrt(bd) - hw; o.y = by;
    },
  };
}

export function createGroundEdits(json = null) {
  const R = EDIT_RULES, reach = R.reach, k = 1 / R.bank;
  let recs = [], shapes = [], grid = new Map(), off = false, version = 0, seq = 0;
  const byId = new Map(), fns = new Set();
  const ev = { d: 0, y: 0 };

  function index() {
    shapes = recs.map(prepare); grid = new Map(); byId.clear();
    shapes.forEach((S, i) => {
      byId.set(S.rec.id, S.rec);
      const i0 = Math.floor((S.x0 - reach) / CELL), i1 = Math.floor((S.x1 + reach) / CELL), j0 = Math.floor((S.z0 - reach) / CELL), j1 = Math.floor((S.z1 + reach) / CELL);
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) { const key = ii + ',' + j; (grid.get(key) || grid.set(key, []).get(key)).push(i); }
    });
    for (const r of recs) { const m = /^e(\d+)$/.exec(r.id); if (m) seq = Math.max(seq, +m[1]); }
  }
  // a clear patch changes no ground: what it touches is itself + the trees' clearance (plant.js EDIT_CLEAR) — 6 m
  const boundsOf = S => { const m = S.clear ? 6 : reach; return [S.x0 - m, S.z0 - m, S.x1 + m, S.z1 + m]; };
  function emit(e) { version++; for (const f of [...fns]) { try { f(e); } catch (err) { console.warn('realmkit edits listener', err); } } }

  const api = {
    get size() { return off ? 0 : recs.length; },
    get count() { return recs.length; },
    get version() { return version; },
    list: () => recs.slice(),
    get: id => byId.get(String(id)) || null,
    add(r) {
      const rec = normaliseEdit(r, 'e' + (seq + 1));
      while (!r.id && byId.has(rec.id)) rec.id = 'e' + (++seq + 1);
      if (byId.has(rec.id)) throw new Error('realmkit edits: id ' + rec.id + ' is taken');
      recs.push(rec); index();
      emit({ type: 'add', rec, bounds: boundsOf(shapes[shapes.length - 1]) });
      return rec;
    },
    remove(id) {
      const i = recs.findIndex(r => r.id === String(id)); if (i < 0) return false;
      const S = shapes[i], rec = recs[i];
      recs.splice(i, 1); index();
      emit({ type: 'remove', rec, bounds: boundsOf(S) });
      return true;
    },
    /** Replace the whole list (a save, a server's list). One 'load' event over the old and new edits' bounds. */
    load(j) {
      if (j && j.format && j.format !== GROUND_EDITS_FORMAT) throw new Error('realmkit edits: unknown format ' + j.format);
      const before = shapes.map(boundsOf);
      recs = (j?.edits || []).map((r, i) => normaliseEdit(r, 'e' + (i + 1))); index();
      const all = [...before, ...shapes.map(boundsOf)];
      emit({ type: 'load', rec: null, bounds: all.length ? [Math.min(...all.map(b => b[0])), Math.min(...all.map(b => b[1])), Math.max(...all.map(b => b[2])), Math.max(...all.map(b => b[3]))] : null, rects: all });
      return recs.length;
    },
    clear() { return api.load(null); },
    toJSON: () => ({ format: GROUND_EDITS_FORMAT, edits: recs.map(r => JSON.parse(JSON.stringify(r))) }),
    onChange(f) { fns.add(f); return () => fns.delete(f); },
    bounds(rec) { const S = shapes.find(s => s.rec.id === rec?.id) || prepare(normaliseEdit(rec, 'x')); return boundsOf(S); },
    touches(x0, z0, x1, z1) {
      if (off || !recs.length) return false;
      for (const S of shapes) if (S.x1 + reach >= x0 && S.x0 - reach <= x1 && S.z1 + reach >= z0 && S.z0 - reach <= z1) return true;
      return false;
    },
    /** Run fn with every edit off (the ground as the generator made it). */
    suspend(fn) { const was = off; off = true; try { return fn(); } finally { off = was; } },
    get suspended() { return off; },

    /** The ground at (x, z) with every edit, given the ground h without them: the core flat at its height, the banks
     *  1 : 1.5 from the core's edge until they meet the ground (or EDIT_RULES.reach), later edits over earlier ones. */
    carve(h, x, z) {
      if (off || !recs.length) return h;
      const L = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); if (!L) return h;
      for (let q = 0; q < L.length; q++) {
        const S = shapes[L[q]];
        if (S.clear || x < S.x0 - reach || x > S.x1 + reach || z < S.z0 - reach || z > S.z1 + reach) continue;
        S.eval(x, z, ev);
        if (ev.d <= 0) h = ev.y;
        else if (ev.d < reach) { const b = ev.d * k; h = h < ev.y - b ? ev.y - b : h > ev.y + b ? ev.y + b : h; }
      }
      return h;
    },
    /** Is (x, z) — whose edited ground is h — on an edit (its core, or a bank that cut or filled the ground)? The
     *  newest edit first. out.core: metres past the nearest core's edge (< 0 inside). */
    at(x, z, h, out = { on: false, id: null, kind: null, core: 1e9 }) {
      out.on = false; out.id = null; out.kind = null; out.core = 1e9;
      if (off || !recs.length) return out;
      const L = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); if (!L) return out;
      for (let q = L.length - 1; q >= 0; q--) {
        const S = shapes[L[q]];
        if (x < S.x0 - reach || x > S.x1 + reach || z < S.z0 - reach || z > S.z1 + reach) continue;
        S.eval(x, z, ev);
        if (ev.d < out.core) out.core = ev.d;
        if (out.on) continue;
        if (S.clear) { if (ev.d <= 0) { out.on = true; out.id = S.rec.id; out.kind = 'clear'; } continue; }
        if (ev.d <= 0 || (ev.d < reach && Math.abs(Math.abs(h - ev.y) - ev.d * k) < R.on)) { out.on = true; out.id = S.rec.id; out.kind = S.rec.kind; }
      }
      return out;
    },
    /** H5: the surface laid at (x, z) — the newest edit whose flat core covers the point: its meta.surface ('dirt',
     *  'gravel', 'paved', … a game's own words), 'pad' for a pad without one, 'worked' for a road without one; null off
     *  every core (banks are plain worked earth: null). Drive Kit's grip per surface reads this (H6). */
    surfaceAt(x, z) {
      if (off || !recs.length) return null;
      const L = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); if (!L) return null;
      for (let q = L.length - 1; q >= 0; q--) {
        const S = shapes[L[q]];
        if (x < S.x0 || x > S.x1 || z < S.z0 || z > S.z1) continue;
        S.eval(x, z, ev);
        if (ev.d <= 0) { if (S.clear && !S.rec.meta?.surface) continue; return S.rec.meta?.surface ?? (S.rec.kind === 'pad' ? 'pad' : 'worked'); }
      }
      return null;
    },
  };
  if (json) api.load(json);
  return api;
}

// ---------------------------------------------------------------- planning (reads the realm's ground)
/** A pad's record and whether its cut / fill stays within the limit (the ground sampled over its core, 1 m apart). */
export function planPad(realm, { x, z, w, d, yaw = 0, y = null, id, meta } = {}) {
  const c = Math.cos(yaw), s = Math.sin(yaw), nu = Math.max(2, Math.ceil(w)), nv = Math.max(2, Math.ceil(d));
  const at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
  const g = [];
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { const [px, pz] = at((a / nu - 0.5) * w, (b / nv - 0.5) * d); g.push(realm.heightAt(px, pz)); }
  // (no height given: halfway between the lowest and the highest ground under it — the least cut and fill)
  if (y === null || !Number.isFinite(y)) y = (Math.min(...g) + Math.max(...g)) / 2;
  let cut = 0, fill = 0;
  for (const h of g) { cut = Math.max(cut, h - y); fill = Math.max(fill, y - h); }
  const rec = normaliseEdit({ id, kind: 'pad', x, z, w, d, yaw, y, meta }, id);
  const lim = EDIT_RULES.maxCut + 0.005;
  const ok = cut <= lim && fill <= lim;
  return { rec, ok, reason: ok ? '' : cut > lim ? `Cuts ${cut.toFixed(1)} m into the ground (the most is ${EDIT_RULES.maxCut} m)` : `Fills ${fill.toFixed(1)} m above the ground (the most is ${EDIT_RULES.maxCut} m)`, cut: +cut.toFixed(2), fill: +fill.toFixed(2) };
}

/** A road's record: the graded profile along the line, the ends on the ground. */
export function planRoad(realm, { pts, w = 4, grade = EDIT_RULES.grade, id, meta } = {}) {
  if (!pts || pts.length < 2) throw new Error('realmkit edits: a road needs two points or more');
  // the line every 2 m (the corners kept)
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2));
    for (let k = 0; k < n; k++) P.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  P.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
  const n = P.length, sAt = new Float64Array(n);
  for (let i = 1; i < n; i++) sAt[i] = sAt[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const g = P.map(([x, z]) => realm.heightAt(x, z));
  // smoothed along the line (± EDIT_RULES.smooth m), the ends on the ground
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let sm = 0, c = 0; for (let j = i; j >= 0 && sAt[i] - sAt[j] <= EDIT_RULES.smooth; j--) { sm += g[j]; c++; } for (let j = i + 1; j < n && sAt[j] - sAt[i] <= EDIT_RULES.smooth; j++) { sm += g[j]; c++; } y[i] = sm / c; }
  y[0] = g[0]; y[n - 1] = g[n - 1];
  // relaxed to the grade both ways, inside the cut / fill box (the ends pinned)
  const M = EDIT_RULES.maxCut;
  for (let round = 0; round < 80; round++) {
    let moved = 0;
    for (let i = 1; i < n; i++) { const ds = sAt[i] - sAt[i - 1], v = clamp(y[i], y[i - 1] - grade * ds, y[i - 1] + grade * ds); if (i < n - 1) { moved = Math.max(moved, Math.abs(v - y[i])); y[i] = v; } }
    for (let i = n - 2; i >= 0; i--) { const ds = sAt[i + 1] - sAt[i], v = clamp(y[i], y[i + 1] - grade * ds, y[i + 1] + grade * ds); if (i > 0) { moved = Math.max(moved, Math.abs(v - y[i])); y[i] = v; } }
    for (let i = 1; i < n - 1; i++) { const v = clamp(y[i], g[i] - M, g[i] + M); moved = Math.max(moved, Math.abs(v - y[i])); y[i] = v; }
    if (moved < 1e-4) break;
  }
  // kept every EDIT_RULES.keep metres (and the corners and the last point)
  const corner = new Set(); { let s = 0; for (let i = 0; i < pts.length; i++) { if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); corner.add(Math.round(s * 1000)); } }
  const out = []; let last = -1e9;
  for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || sAt[i] - last >= EDIT_RULES.keep - 1e-6 || corner.has(Math.round(sAt[i] * 1000))) { out.push(P[i][0], P[i][1], y[i]); last = sAt[i]; }
  const rec = normaliseEdit({ id, kind: 'road', w, pts: out, meta }, id);
  // what the stored (rounded) profile does
  let cut = 0, fill = 0, gr = 0;
  const q = rec.pts, m = q.length / 3;
  for (let i = 0; i < m; i++) { const h = realm.heightAt(q[i * 3], q[i * 3 + 1]); cut = Math.max(cut, h - q[i * 3 + 2]); fill = Math.max(fill, q[i * 3 + 2] - h); }
  for (let i = 1; i < m; i++) { const L = Math.hypot(q[i * 3] - q[i * 3 - 3], q[i * 3 + 1] - q[i * 3 - 2]); if (L > 0.5) gr = Math.max(gr, Math.abs(q[i * 3 + 2] - q[i * 3 - 1]) / L); }
  const lim = M + 0.05, okCut = cut <= lim && fill <= lim, okGrade = gr <= grade + 0.006;
  return {
    rec, ok: okCut && okGrade,
    reason: !okCut ? `Needs a ${Math.max(cut, fill).toFixed(1)} m ${cut > fill ? 'cutting' : 'fill'} (the most is ${M} m)` : !okGrade ? `Too steep: ${(gr * 100).toFixed(0)} % (the most is ${(grade * 100).toFixed(0)} %)` : '',
    cut: +cut.toFixed(2), fill: +fill.toFixed(2), grade: +gr.toFixed(3), length: +sAt[n - 1].toFixed(1),
  };
}
