// Drive Kit — the test track dressed (T4, tools overhaul 2026-12-15: "dress the test track with trees, rocks, fences and a
// few buildings from the kits, and a nicer ground and verge. Keep its own renderer and physics; the dressing goes
// outside the driveable lanes, or collides if it's on them").
//
// Pure (no three.js): the review page draws the plan through each kit's own door (Tree Kit makeForest, Biome Kit
// buildProps + its painted ground material, House Kit build) and hands the solid parts to the physics (trunks as the
// Drive Kit tree source, boulders as spheres, buildings and fences as boxes). tests/dress.test.mjs asks the same plan.
//
//   const D = planDressing(T, { seed })   T = createTrack(...)
//     → { trees: [{ id, x, y, z, h, rot, r }], rocks: [Biome Kit items + r], fences: [{ a, b, kind }],
//         buildings: [{ frontier | kind, at, facing, w, d }], counts }
//   groundPaint(T, x, z) → { weights[8] (Biome Kit SURFACES), color [r, g, b] 0..1 }   the painted ground + verges
//   clearance(T, x, z)   → metres to the nearest driving zone, pad or lane between them (< 0 inside one)
//   checkDressing(D, T)  → [] or the problems (a piece on a lane, a trunk or a rock floating or sunk)
//   nearTrees(D) / nearBoxes(D, boxes)   → (x, z, r) → the solid things near a point (Drive Kit sources)
import { PROPS, LOOKS, BIOMES } from '../../biomekit/js/data.js';
import { rngOf, seat, propFootprint, rockSetOf, rockLook, trunkHit } from '../../biomekit/js/plan.js';

const TAU = Math.PI * 2;
export const SURFACES = BIOMES.surfaces;          // grass, forest_floor, dirt, sand, snow, ash, mud, gravel
const S = Object.fromEntries(SURFACES.map((s, i) => [s, i]));
/** How far the dressing keeps from every zone (driving room past a lane's edge) and the pad's run-outs. */
export const MARGIN = { zone: 9, pad: 26, corridor: 9 };
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
// what each zone is painted with: [surface, second surface, its share, colour]
const ZONE_PAINT = {
  paved: ['gravel', null, 0, '#6e7177'], gravel: ['gravel', 'dirt', 0.2, '#a89f8c'], dirt: ['dirt', null, 0, '#8a6a48'], grass: ['grass', 'dirt', 0.15, '#7a9a52'],
  mud: ['mud', 'dirt', 0.3, '#5a4a33'], bumps: ['dirt', 'gravel', 0.3, '#a8905e'], ramp: ['dirt', 'gravel', 0.4, '#a58a5c'], climb: ['gravel', 'dirt', 0.3, '#8f8b80'],
  moguls: ['dirt', 'grass', 0.35, '#94875c'], rocks: ['gravel', 'dirt', 0.5, '#8b8676'], logs: ['dirt', 'forest_floor', 0.4, '#7f6d4c'],
};
const PAD = { r: 12 };

/** Signed distance from (x, z) to a zone rectangle (negative inside). */
const rectDist = (z, x, y) => { const dx = Math.max(z.x0 - x, 0, x - z.x1), dy = Math.max(z.z0 - y, 0, y - z.z1); if (dx || dy) return Math.hypot(dx, dy); return -Math.min(x - z.x0, z.x1 - x, y - z.z0, z.z1 - y); };
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
/** The runs a driver takes from the pad to every place on the track (kept free: the open grass between them). */
export function corridors(T) {
  const [cx, cz] = T.at, out = [];
  for (const s of Object.values(T.spots)) out.push([cx, cz, s.at[0], s.at[1]]);
  for (const z of T.zones) out.push([cx, cz, (z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2]);
  return out;
}
/** Metres from (x, z) to the nearest place a car is meant to drive (zone, pad, a run between them); < 0 = on one. */
export function clearance(T, x, z, cor = corridors(T)) {
  let d = Math.hypot(x - T.at[0], z - T.at[1]) - PAD.r - (MARGIN.pad - MARGIN.zone);
  for (const zn of T.zones) d = Math.min(d, rectDist(zn, x, z));
  for (const [ax, az, bx, bz] of cor) d = Math.min(d, segDist(x, z, ax, az, bx, bz) - (MARGIN.corridor - MARGIN.zone));
  return d - MARGIN.zone;
}

/** The painted ground: each zone its own surface, a worn verge round it (dirt fading into the grass), meadow elsewhere. */
export function groundPaint(T, x, z) {
  const w = new Array(SURFACES.length).fill(0);
  let best = null, bd = Infinity;
  for (const zn of T.zones) { if (zn.kind === 'lake' || zn.kind === 'snow') continue; const d = rectDist(zn, x, z); if (d < bd) { bd = d; best = zn; } }
  const pad = Math.hypot(x - T.at[0], z - T.at[1]) - PAD.r;
  // meadow: grass with a little forest floor in patches, the tint drifting slowly
  const n = 0.5 + 0.5 * Math.sin(x * 0.031 + 1.7) * Math.cos(z * 0.027 - 0.4), n2 = 0.5 + 0.5 * Math.sin(x * 0.11 - z * 0.07);
  const grass = hexRgb('#6f9a4e'), lush = hexRgb('#87a85a'), dry = hexRgb('#9aa060');
  let col = grass.map((v, i) => v + (lush[i] - v) * n * 0.6 + (dry[i] - v) * n2 * 0.25);
  w[S.grass] = 0.85 - n2 * 0.15; w[S.forest_floor] = 0.15 + n2 * 0.15;
  const mix = (surf, second, share, hex, k) => {
    for (let i = 0; i < w.length; i++) w[i] *= 1 - k;
    w[S[surf]] += (1 - share) * k; if (second) w[S[second]] += share * k;
    const c = hexRgb(hex); col = col.map((v, i) => v + (c[i] - v) * k);
  };
  // the verge: a worn band of dirt 0-3 m round each zone and the pad (tyres run off the edges)
  const edge = Math.min(bd, pad);
  if (edge > 0 && edge < 3.5) mix('dirt', 'grass', 0.5, '#8d7a55', 0.55 * (1 - edge / 3.5));
  if (best && bd <= 0.6) { const P = ZONE_PAINT[best.kind] || ZONE_PAINT.dirt; mix(P[0], P[1], P[2], P[3], Math.min(1, (0.6 - bd) / 1.2)); }
  if (pad <= 0.6) mix('gravel', null, 0, '#c4bdab', Math.min(1, (0.6 - pad) / 1.2));
  // F4: the lake's bed (sand in the shallows, mud deeper; the Biome Kit shore ribbon lies over its edge) and the snow field
  if (T.lakeDist) { const ld = T.lakeDist(x, z); if (ld > -6) { const k = Math.min(1, (ld + 6) / 6); mix('sand', 'mud', Math.min(0.7, Math.max(0, ld) * 0.06), ld > 0 ? '#9c8b66' : '#c9b68c', k); } }
  // (the snow itself is js/snow.js's own surface over this: here the ground under it — damp, darker grass at the melting
  // fringe, snow-white under the field so no green shows through a gap)
  if (T.snowAt) { const k = T.snowAt(x, z); if (k > 0) { mix('mud', 'grass', 0.6, '#6f7f5e', Math.min(1, k * 2.2) * 0.55); if (k > 0.6) mix('snow', null, 0, '#e9eef3', (k - 0.6) / 0.4); } }
  return { weights: w, color: col };
}

function boulder(kind, x, z, size, r, groundAt, set) {
  const P = PROPS.kinds[kind], look = Math.floor(r() * LOOKS), rot = r() * TAU, F = propFootprint(kind, look, size);
  const st = seat(groundAt, x, z, F.reach * 0.9, P.align);
  return { kind, x, y: st.y, z, rot, size, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'hills', solid: !!P.solid, reach: F.reach, height: F.height, ...rockLook(kind, set, (rot / TAU * 7.31) % 1) };
}

export function planDressing(T, { seed = 5, density = 1 } = {}) {
  const r = rngOf(seed * 7907 + 3), groundAt = T.heightAt, [cx, cz] = T.at, cor = corridors(T);
  const set = rockSetOf('hills');
  const busy = [];
  const hits = (x, z, rr) => busy.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + rr);
  const clear = (x, z, rr) => clearance(T, x, z, cor) > rr;
  const trees = [], rocks = [], fences = [], buildings = [];
  // how much the ground rises across a footprint (nothing on a climb's face or the bowl's steep rim)
  const slope = (x, z, rr) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU, y = groundAt(x + (i ? Math.cos(a) * rr : 0), z + (i ? Math.sin(a) * rr : 0)); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };

  // ---------------- buildings: a frontier garage, a fuel stop and a workshop by the pad; a barn and a hay store out west
  const B = [['garage', 'frontier', 30, 52, Math.PI, 12, 9], ['fuel-stop', 'frontier', 50, 50, Math.PI, 6, 6], ['workshop', 'frontier', -70, -52, 0, 12, 9],
    ['barn', 'kind', -72, 52, Math.PI / 2, 12, 9], ['haystore', 'kind', -60, 70, 0, 9, 6]];
  for (const [id, key, x, z, facing, w, d] of B) {
    const rr = Math.hypot(w, d) / 2;
    let X = cx + x, Z = cz + z;
    // the spot named, else the nearest free one round it (4 m rings) on level-enough ground
    const ok = (px, pz) => clear(px, pz, rr) && !hits(px, pz, rr) && slope(px, pz, rr) < 2.5;
    for (let k = 1; k < 40 && !ok(X, Z); k++) { const a = k * 2.39996, dd = 4 * Math.sqrt(k); X = cx + x + Math.cos(a) * dd; Z = cz + z + Math.sin(a) * dd; }
    if (!ok(X, Z)) continue;
    buildings.push({ [key]: id, at: [X, Z], facing, w, d });
    busy.push([X, Z, rr + 2]);
  }
  // ---------------- fences: wood rails along the outside of the surface lanes and the gravel grade
  for (const zn of T.zones.filter(z => z.kind === 'paved' || z.kind === 'mud' || z.kind === 'gravel')) {
    const outer = zn.kind === 'paved' ? zn.z0 - MARGIN.zone - 0.5 : zn.kind === 'mud' ? null : zn.z1 + MARGIN.zone + 0.5;
    if (outer == null || zn.x1 - zn.x0 > 200) continue;
    for (let x = zn.x0 + 4; x < zn.x1 - 4; x += 13) {
      const a = [x, outer], b = [Math.min(zn.x1 - 4, x + 10.4), outer];
      if ([a, b].every(([px, pz]) => clear(px, pz, 0.3) && !hits(px, pz, 0.3))) fences.push({ a, b, kind: 'wood' });
    }
  }
  for (const f of fences) busy.push([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2, Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]) / 2 + 0.5]);

  // ---------------- trees (owner rule: a grown tree is 18-27 m): copses round the track, a line along the lanes' fence
  const plant = (id, x, z, h) => {
    const tr = trunkHit(id, h);
    if (!clear(x, z, tr + 1.5) || hits(x, z, tr + 1.5) || slope(x, z, tr + 0.5) > 0.9) return false;
    let y = groundAt(x, z); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; y = Math.min(y, groundAt(x + Math.cos(a) * tr, z + Math.sin(a) * tr)); }
    trees.push({ id, x, y, z, h, rot: r() * TAU, r: tr });
    busy.push([x, z, tr + 2]);
    return true;
  };
  const COPSE = [[-150, -95, 'pine'], [-20, -120, 'oak'], [70, -95, 'beech'], [175, -70, 'pine'], [215, 10, 'oak'], [200, 75, 'beech'], [110, 95, 'oak'], [20, 135, 'pine'],
    [-60, 120, 'beech'], [-150, 85, 'oak'], [-175, -10, 'pine'], [-120, -55, 'birch'], [80, 55, 'oak'], [-35, 95, 'birch']];
  const H = { oak: [19, 24], beech: [21, 26], pine: [22, 28], birch: [18, 22] };
  for (const [x0, z0, id] of COPSE) {
    const n = Math.round((7 + r() * 6) * density);
    for (let k = 0, made = 0; k < n * 5 && made < n; k++) {
      const a = r() * TAU, d = 4 + Math.sqrt(r()) * 24, sp = r() < 0.18 ? (id === 'pine' ? 'birch' : 'pine') : id, [h0, h1] = H[sp];
      if (plant(sp, cx + x0 + Math.cos(a) * d, cz + z0 + Math.sin(a) * d, h0 + r() * (h1 - h0))) made++;
    }
  }
  // F4: snowy pines round the snow field (the page draws the ones by the snow with snow on them)
  if (T.snowAt) for (const [x0, z0] of [[-158, -150], [-60, -150], [-165, -70], [-110, -160]]) {
    const n = Math.round(8 * density);
    for (let k = 0, made = 0; k < n * 5 && made < n; k++) { const a = r() * TAU, d = 3 + Math.sqrt(r()) * 16; if (plant(r() < 0.85 ? 'pine' : 'birch', cx + x0 + Math.cos(a) * d, cz + z0 + Math.sin(a) * d, 18 + r() * 8)) made++; }
  }
  for (let k = 0; k < 160 && trees.length < 150 * density; k++) {   // lone trees over the open grass
    const a = r() * TAU, d = 40 + r() * 210;
    plant(['oak', 'beech', 'pine', 'birch'][k % 4], cx + Math.cos(a) * d, cz + Math.sin(a) * d, 18 + r() * 7);
  }
  // ---------------- rocks: Biome Kit boulders and outcrops in the rough
  for (let k = 0; k < 120 && rocks.length < 46 * density; k++) {
    const a = r() * TAU, d = 30 + r() * 220, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const kind = ['boulder', 'mossy_boulder', 'rock_cluster', 'cracked_boulder'][Math.floor(r() * 4)], size = 1.2 + r() * 2;
    const it = boulder(kind, x, z, size, r, groundAt, set);
    if (!clear(x, z, it.reach) || hits(x, z, it.reach) || slope(x, z, it.reach) > it.reach * 0.6) continue;
    rocks.push(it); busy.push([x, z, it.reach + 0.5]);
  }
  // ---------------- F4: snow drifts round the snow field's edge (soft: nothing collides with them)
  const drifts = [];
  if (T.snowAt) {
    for (let k = 0; k < 160 && drifts.length < 26 * density; k++) {
      const x = cx - 150 + r() * 90, z = cz - 146 + r() * 78, e = T.snowAt(x, z);
      if (e <= 0.15 || e >= 0.85 || hits(x, z, 1.5)) continue;
      const kind = r() < 0.8 ? 'snow_drift' : 'ice_chunk', P = PROPS.kinds[kind], look = Math.floor(r() * LOOKS), size = (kind === 'snow_drift' ? 1.6 : 0.7) + r() * 1.2, F = propFootprint(kind, look, size), st = seat(groundAt, x, z, F.reach * 0.9, P.align);
      drifts.push({ kind, x, y: st.y, z, rot: r() * TAU, size, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'tundra', solid: false });
    }
  }
  // ---------------- grass tufts and stones round the trees and rocks (nothing collides with them)
  const small = [];
  for (const t of [...trees.slice(0, 90), ...rocks]) for (let k = 0; k < 2; k++) {
    const a = r() * TAU, d = 1.5 + r() * 4, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, kind = r() < 0.7 ? 'grass_tuft' : 'flower_patch';
    if (!clear(x, z, 0.5) || (T.snowAt && T.snowAt(x, z) > 0)) continue;
    const P = PROPS.kinds[kind], look = Math.floor(r() * LOOKS), size = 0.8 + r() * 0.5, F = propFootprint(kind, look, size), st = seat(groundAt, x, z, F.reach * 0.9, P.align);
    small.push({ kind, x, y: st.y, z, rot: r() * TAU, size, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'hills', solid: false });
  }
  // (the Biome Kit drifts read as flat grey discs beside js/snow.js's own snow surface: only the ice chunks stay)
  small.push(...drifts.filter(d => d.kind === 'ice_chunk'));
  const counts = { trees: trees.length, rocks: rocks.length, fences: fences.length, buildings: buildings.length, small: small.length, drifts: drifts.length };
  return { trees, rocks, small, fences, buildings, counts };
}

/** [] when every piece is off the driving places and stands on the ground. */
export function checkDressing(D, T) {
  const bad = [], cor = corridors(T), g = T.heightAt;
  for (const t of D.trees) {
    if (clearance(T, t.x, t.z, cor) < t.r) bad.push({ what: 'tree on a driving place', id: t.id, at: [t.x, t.z] });
    if (t.y > g(t.x, t.z) + 0.02) bad.push({ what: 'tree floating', at: [t.x, t.z] });
    if (t.y < g(t.x, t.z) - 1.5) bad.push({ what: 'tree sunk', at: [t.x, t.z] });
  }
  for (const k of D.rocks) {
    if (clearance(T, k.x, k.z, cor) < k.reach) bad.push({ what: 'rock on a driving place', kind: k.kind, at: [k.x, k.z] });
    if (k.y > g(k.x, k.z) + 0.02) bad.push({ what: 'rock floating', at: [k.x, k.z] });
    if (k.y < g(k.x, k.z) - Math.max(0.5, k.reach * 0.9)) bad.push({ what: 'rock sunk', at: [k.x, k.z] });
  }
  for (const b of D.buildings) if (clearance(T, b.at[0], b.at[1], cor) < Math.hypot(b.w, b.d) / 2) bad.push({ what: 'building on a driving place', at: b.at });
  for (const f of D.fences) for (const p of [f.a, f.b]) if (clearance(T, p[0], p[1], cor) < 0.2) bad.push({ what: 'fence on a driving place', at: p });
  return bad;
}

/** A Drive Kit tree source: trunks near (x, z) → [{ x, z, r, id }] (every one solid: vehicles stop against it). */
export function nearTrees(D) {
  const list = D.trees.map((t, i) => ({ x: t.x, z: t.z, r: Math.max(0.25, t.r), id: 'dress' + i }));
  return { near: (x, z, rr) => list.filter(t => Math.abs(t.x - x) < rr && Math.abs(t.z - z) < rr && Math.hypot(t.x - x, t.z - z) < rr) };
}
/** A Drive Kit statics source from House Kit collision boxes ({ at:[x,z], w, d, yaw, y0, y1 }) → Jolt boxes near a point. */
export function nearBoxes(boxes) {
  const list = boxes.filter(b => b.y1 - b.y0 > 0.2).map((b, i) => {
    const h = (b.y1 - b.y0) / 2, q = [0, Math.sin((b.yaw || 0) / 2), 0, Math.cos((b.yaw || 0) / 2)];
    return { key: 'hk' + i, kind: 'box', at: [b.at[0], b.y0 + h, b.at[1]], half: [b.w / 2, h, b.d / 2], quat: q, reach: Math.hypot(b.w, b.d) / 2 };
  });
  return (x, z, rr) => list.filter(b => Math.hypot(b.at[0] - x, b.at[2] - z) < rr + b.reach);
}

/**
 * T5 (tools overhaul, lead review: "you can walk through the new buildings and fences on foot"): the same dressing as
 * the walker's (Realm Kit controls) two sources — trunks and boulders as circles, House Kit buildings and fences as
 * turned boxes (Realm Kit's box format, the same boxes the vehicles hit). Pure.
 *   walkSolids(D, boxes) → { colliders(x, z, r) → [[x, z, radius]], boxes(x, z, r) → [{ x, z, w, d, yaw, y0, y1 }] }
 */
export function walkSolids(D, boxes = []) {
  const circles = [...D.trees.map(t => [t.x, t.z, Math.max(0.25, t.r)]), ...D.rocks.map(k => [k.x, k.z, Math.max(0.3, Math.min(k.reach * 0.8, k.reach))])];
  const list = boxes.filter(b => b.y1 - b.y0 > 0.2).map(b => ({ x: b.at[0], z: b.at[1], w: b.w, d: b.d, yaw: b.yaw || 0, y0: b.y0, y1: b.y1, reach: Math.hypot(b.w, b.d) / 2 }));
  return {
    colliders: (x, z, r) => circles.filter(([cx, cz, cr]) => Math.abs(cx - x) < r + cr && Math.abs(cz - z) < r + cr),
    boxes: (x, z, r) => list.filter(b => Math.hypot(b.x - x, b.z - z) < r + b.reach),
  };
}

/** The rock garden's physics spheres drawn as Biome Kit boulders (as wide as the sphere, seated on the ground). */
export function trackRock(s, i, groundAt) {
  const r = rngOf(1000 + i), kind = i % 3 ? 'boulder' : 'mossy_boulder', look = i % LOOKS, P = PROPS.kinds[kind];
  let size = s.r * 2.2, F = propFootprint(kind, look, size);
  size *= (s.r * 1.15) / Math.max(0.05, F.reach); F = propFootprint(kind, look, size);
  const st = seat(groundAt, s.at[0], s.at[2], F.reach * 0.9, P.align);
  return { kind, x: s.at[0], y: st.y, z: s.at[2], rot: r() * TAU, size, scale: F.scale, look, normal: st.normal, tone: P.tone, b: 'hills', solid: true, ...rockLook(kind, rockSetOf('hills'), r()) };
}
