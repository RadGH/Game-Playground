// House Kit — the pure "lay out a place" step (no DOM, no three.js): a JSON description of a village / street / a few
// houses / bridges + a seed → every house record, fence, prop, lane and bridge, their parts, and the COLLISION BOXES a
// game needs (rule 22: what blocks you is what is drawn — a server can call this without three.js and get the same
// boxes the browser draws round). js/housekit.js turns the result into one three.js mesh per chunk.
//
//   const L = describeLayout(desc, styles, { groundAt, quality })
//   L.houses   [{ house, ctx, parts, look, smoke }]       house frame parts (js/build.js places them by house.at / facing)
//   L.world    [parts]                                    fences, props, lanes, bridges — world frame
//   L.boxes    [{ kind, id?, at:[x,z], w, d, yaw, y0, y1 }]  oriented boxes: w across the box's own x, d along its z,
//                                                         turned by yaw about +y (the same turn as a house's facing)
//   L.bridges  [{ deck:[[x,y,z]…], width, length }]       the walked centre line of each bridge
//
// A description (all optional, plain JSON):
//   { seed, culture, quality,
//     streets: [{ from:[x,z], to:[x,z], width, sides: 'both'|'left'|'right', culture, seed, yards, props, lamps }],
//     houses:  [{ at:[x,z], facing, cells:[wide,deep], storeys, style, culture, roof, roofKind, plaster, seed, shop,
//                 trade, jetty, chimney, kind (landmark), type (one-storey type), door, yard }],
//     props:   [{ kind, at:[x,z], facing }],  fences: [{ a:[x,z], b:[x,z], kind }],
//     farms:   [{ at:[x,z], size:[w,d], yaw, fence, store }]   a fenced field: gate + track to the nearest street + hay store (planFarm)
//     bridges: [{ a:[x,z], b:[x,z], y, kind, width, arch, base, spans, rails }] }
// Facing: a house's front (its door side) looks along (−sin facing, −cos facing); facing 0 = its door faces −z.
import { describeHouse, describeFence, describeProp, describeBridge, rng, rngFor, pickWeighted, houseForm, fitForm, wheelBox } from './describe.js';

const r3 = v => Math.round(v * 1000) / 1000;
const ROOF_PITCH = 1.2;                                                // roof height allowance for a house box (rise / half span)

/** A local point of a house frame → world [x, z]. */
export function toWorld(at, facing, lx, lz) {
  const c = Math.cos(facing), s = Math.sin(facing);
  return [r3(at[0] + lx * c + lz * s), r3(at[1] - lx * s + lz * c)];
}

/**
 * A full house record (what describeHouse takes) from a short spec. The floor sits on the highest ground under the
 * footprint, the plinth goes down to the lowest (like Oathwild's planner). Returns { house, ctx }.
 */
export function houseRecord(spec, S, { groundAt = null, id = 'house', seed = 1, quality = 'medium' } = {}) {
  const C = S.cell, land = spec.kind ? S.landmarks[spec.kind] : null;
  const [wc, dc] = land ? land.cells : spec.cells || [spec.wide ?? 3, spec.deep ?? 2];
  const storeys = land ? land.storeys : spec.storeys ?? 2;
  const W = wc * C, D = dc * C, at = spec.at || [0, 0], facing = spec.facing || 0;
  const g = groundAt || (() => spec.ground ?? 0);
  let lo = Infinity, hi = -Infinity;
  // the whole footprint, about every metre (a bank or a hump between the corners must not poke through the floor)
  const nW = Math.max(2, Math.ceil(W)), nD = Math.max(2, Math.ceil(D));
  for (let i = 0; i <= nW; i++) for (let k = 0; k <= nD; k++) { const [x, z] = toWorld(at, facing, -W / 2 + W * i / nW, -D / 2 + D * k / nD); const y = g(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const doorCell = Math.max(0, Math.min(wc - 1, spec.door ?? (wc <= 2 ? 0 : 1)));
  const doorAt = toWorld(at, facing, -W / 2 + C * (doorCell + 0.5), -D / 2 - 1.1);
  const house = {
    id: spec.id || id, at, w: W, d: D, facing, cells: [wc, dc], storeys, floorY: r3(hi + 0.12), baseY: r3(lo - 0.25),
    style: spec.style || land?.style || 'timber', roof: spec.roof ?? 0, plaster: spec.plaster ?? 0,
    door: { cell: doorCell, at: doorAt }, shop: !!spec.shop || !!spec.trade, jetty: !!spec.jetty && storeys > 1, chimney: spec.chimney ?? land?.chimney ?? true,
    seed: (spec.seed ?? seed) >>> 0,
  };
  for (const k of ['roofKind', 'trade', 'kind', 'type', 'culture', 'ridge', 'pitch', 'name', 'wheelSide']) if (spec[k] != null) house[k] = spec[k];
  if (house.kind) delete house.type;
  const fitted = fitForm(house, S);
  Object.assign(house, fitted);
  const yd = spec.yard === false ? 0 : spec.yard ?? 0;
  const yardMid = toWorld(at, facing, 0, D / 2 + yd / 2);
  const ctx = { quality, streetY: r3(g(house.door.at[0], house.door.at[1])), yard: yd >= 2.5 ? { d: yd, y: r3(g(yardMid[0], yardMid[1])) } : null };
  return { house, ctx };
}

/** The collision box of a house: its footprint, plinth to roof top. */
export function houseBox(h, S) {
  const top = h.floorY + h.storeys * S.cell, span = Math.min(h.w, h.d);
  return { kind: 'house', id: h.id, at: h.at, w: h.w, d: h.d, yaw: r3(h.facing), y0: h.baseY, y1: r3(top + span / 2 * ROOF_PITCH + 0.6) };
}

/**
 * Every collision box of a house, matching what is drawn (lessons rule 25). A closed house — or one whose open bay is
 * closed by a rail / counter (`bayRail`) — is its footprint. An open bay with no rail can be walked into: the closed
 * cells are one box, the bay's back and side walls, its posts and what stands in it (forge, hay, bench) are boxes of
 * their own. Same frame as houseBox (w across the house's x, d along its z, turned by its facing).
 */
export function houseBoxes(h, S) {
  const F = houseForm(h, S), wc = h.cells[0], bay = Math.min(wc, F.openFront || 0);
  const whole = houseBox(h, S);
  // a mill's water wheel and its race stand out past the side wall: a box of their own
  const extra = [];
  const wb = F.wheel ? wheelBox(F.wheel, h.wheelSide || F.wheel.side, h.w, h.d) : null;
  if (wb) { const b = wb, [x, z] = toWorld(h.at, h.facing, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); extra.push({ kind: 'mill wheel', id: h.id, at: [x, z], w: r3(b.x1 - b.x0), d: r3(b.z1 - b.z0), yaw: r3(h.facing), y0: h.baseY, y1: r3(h.floorY + 2 * F.wheel.r) }); }
  if (!bay || S.bayRails?.[F.bayRail]) return [whole, ...extra];
  const C = S.cell, W = h.w, D = h.d, x1 = -W / 2 + C * bay, t = 0.5, y0 = h.baseY, y1 = whole.y1;
  const box = (kind, lx0, lx1, lz0, lz1, top = y1) => { const [x, z] = toWorld(h.at, h.facing, (lx0 + lx1) / 2, (lz0 + lz1) / 2); return { kind, id: h.id, at: [x, z], w: r3(lx1 - lx0), d: r3(lz1 - lz0), yaw: r3(h.facing), y0, y1: r3(top) }; };
  const out = [];
  if (bay < wc) out.push(box('house', x1 - 0.1, W / 2, -D / 2, D / 2));
  else out.push(box('house wall', W / 2 - t, W / 2, -D / 2, D / 2));
  out.push(box('house wall', -W / 2, x1, D / 2 - t, D / 2));                 // the bay's back wall
  out.push(box('house wall', -W / 2, -W / 2 + t, -D / 2, D / 2));            // its outer side wall
  for (const x of [-W / 2 + 0.15, x1 - 0.15, (x1 - W / 2) / 2]) out.push(box('post', x - 0.2, x + 0.2, -D / 2, -D / 2 + 0.35, h.floorY + C));
  // what stands in the bay: the solid parts describeHouse draws there
  const fy = h.floorY;
  for (const p of describeHouse(h, S, { quality: 'low' }).parts) {
    if (!/^(forge|anvil|water trough|hay bale|manger|workbench|barrel|crate)$/.test(p.tag) || p.s !== 'box' && p.s !== 'kit') continue;
    const w = p.w ?? 1, d = p.d ?? 0.8;
    out.push(box(p.tag, p.p[0] - w / 2, p.p[0] + w / 2, p.p[2] - d / 2, p.p[2] + d / 2, fy + 1.2));
  }
  return out;
}

/**
 * The one-storey rule a town uses (owner #182): about `share` of its houses are one storey, picked per house from its
 * own seed (so choosing never reshuffles the rest of the town): 2 cells wide → a cottage, 3 → a workshop, 4+ → a long
 * house. Returns a type id or null.
 */
export function oneStoreyType(wide, seed, share = 0.3) {
  if (!(share > 0) || rngFor(seed >>> 0, 'one-storey')() >= share) return null;
  return wide <= 2 ? 'cottage' : wide === 3 ? 'workshop' : 'longhouse';
}

const pickRange = ([lo, hi], r) => lo + Math.floor(r() * (hi - lo + 1));

/**
 * A street: houses in terraces down both sides of a lane (alleys between terraces), fenced back yards with the
 * culture's clutter, street props in the alleys, lamps, and the lane itself following the ground.
 */
export function planStreet(st, S, { groundAt = null, seed = 1, culture = null, quality = 'medium' } = {}) {
  const C = S.cell, cul = S.cultures[st.culture || culture] || S.cultures[Object.keys(S.cultures).find(k => !k.startsWith('_'))];
  const cultureId = Object.keys(S.cultures).find(k => S.cultures[k] === cul);
  const r = rng(((st.seed ?? seed) * 2654435761) >>> 0 || 1), g = groundAt || (() => 0);
  const [ax, az] = st.from, dx = st.to[0] - ax, dz = st.to[1] - az, L = Math.hypot(dx, dz);
  const ux = dx / L, uz = dz / L, px = uz, pz = -ux, lw = st.width ?? 5;
  const along = (u, lat) => [ax + ux * u + px * lat, az + uz * u + pz * lat];
  const out = { houses: [], fences: [], props: [], lanes: [] };
  const sides = st.sides === 'left' ? [-1] : st.sides === 'right' ? [1] : [1, -1];
  let n = 0;
  for (const s of sides) {
    const facing = Math.atan2(s * px, s * pz);                       // the door looks back across the lane
    let u = 1 + r() * 2;
    while (u < L - 4) {
      const run = 2 + Math.floor(r() * 3);
      for (let k = 0; k < run && u < L - 4; k++) {
        const wc = pickRange(cul.wide, r), dc = pickRange(cul.deep, r), W = wc * C, D = dc * C;
        if (u + W > L - 0.5) { u = L; break; }
        const off = lw / 2 + cul.setback + D / 2;
        // houses on the left (s = −1) run the other way along their own x: keep the terrace in step with the lane
        const centre = along(u + W / 2, s * off);
        const storeys = pickRange(cul.storeys, r), yd = 4 + Math.floor(r() * 3);
        const spec = {
          at: [r3(centre[0]), r3(centre[1])], facing: r3(facing), cells: [wc, dc], storeys,
          style: pickWeighted(cul.styles, r), culture: cultureId, roof: Math.floor(r() * 4), plaster: Math.floor(r() * 4),
          seed: Math.floor(r() * 1e6), shop: r() < cul.shop, jetty: r() < cul.jetty, chimney: r() < cul.chimney,
          door: wc <= 2 ? Math.floor(r() * 2) : 1 + Math.floor(r() * (wc - 2)), yard: st.yards === false ? 0 : yd,
        };
        const type = oneStoreyType(wc, spec.seed, cul.oneStorey ?? 0);
        if (type) spec.type = type;
        const rec = houseRecord(spec, S, { groundAt: g, id: `${st.id || 'street'}-${s > 0 ? 'r' : 'l'}${++n}`, quality });
        out.houses.push(rec);
        // the yard: fence on its three open sides with a gate, clutter inside
        if (st.yards !== false) {
          const fk = pickWeighted(cul.fences, r), z0 = D / 2, z1 = D / 2 + yd, x0 = -W / 2 + 0.1, x1 = W / 2 - 0.1;
          const T = (lx, lz) => toWorld(rec.house.at, facing, lx, lz);
          for (const [a, b] of [[[x0, z0], [x0, z1]], [[x1, z0], [x1, z1]], [[x0, z1], [-0.8, z1]], [[0.8, z1], [x1, z1]]]) out.fences.push({ a: T(...a), b: T(...b), kind: fk });
          if (st.props !== false) {
            const many = 1 + (W >= 9 && r() < 0.6 ? 1 : 0);
            for (let i = 0; i < many; i++) {
              const kind = pickWeighted(cul.yard, r), lx = -W / 2 + W * (i + 0.5) / many + (r() - 0.5) * 0.8;
              const box = S.colliders[kind];
              if (box && (box[0] > W / many - 0.6 || box[1] > yd - 1.2)) continue;       // would not fit in its share of the yard
              out.props.push({ kind, at: T(lx, z0 + yd * 0.55), facing: r3(facing + (r() - 0.5) * 0.4) });
            }
          }
        }
        // a shop puts a barrel or crate out by its door
        if (spec.shop && st.props !== false) out.props.push({ kind: r() < 0.5 ? 'barrel' : 'crate', at: toWorld(rec.house.at, facing, W / 2 - 0.7, -D / 2 - 0.6), facing: r3(facing) });
        u += W;
      }
      // an alley, with a street prop in it when it fits
      const gap = cul.alley[0] + r() * (cul.alley[1] - cul.alley[0]);
      if (st.props !== false && u < L - 4) {
        const kind = pickWeighted(cul.street, r), box = S.colliders[kind];
        if (!box || Math.max(box[0], box[1]) < gap - 0.6) out.props.push({ kind, at: along(u + gap / 2, s * (lw / 2 + cul.setback + 1.4)).map(r3), facing: r3(facing) });
      }
      u += gap;
    }
  }
  // street lamps every 14 m, alternate sides
  if (st.lamps !== false) for (let u = 6, i = 0; u < L - 2; u += 14, i++) if (r() < cul.lamps) out.props.push({ kind: 'lantern', at: along(u, (i % 2 ? -1 : 1) * (lw / 2 + 0.45)).map(r3), facing: 0 });
  // the lane: one piece following the ground along its centre line (no joints to flicker)
  const nSeg = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: nSeg + 1 }, (_, i) => L * i / nSeg);
  const prof = [...us.map(u => [r3(u), r3(g(...along(u, 0)) + 0.05)]), ...us.slice().reverse().map(u => [r3(u), r3(g(...along(u, 0)) - 0.45)])];
  out.lanes.push({ s: 'prism', m: 'fieldstone', t: '#b8b0a4', top: cul.lane, pts: prof, h: r3(lw), p: [r3(ax), 0, r3(az)], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag: 'lane' });
  return out;
}

/** Everything a description makes, as parts + collision boxes (see the top of this file). */
export function describeLayout(desc, S, { groundAt = null, quality = desc.quality || 'medium' } = {}) {
  const seed = desc.seed ?? 1, culture = desc.culture || null;
  const recs = [], fences = [...(desc.fences || [])], props = [...(desc.props || [])], world = [], boxes = [], bridges = [];
  (desc.houses || []).forEach((spec, i) => recs.push(houseRecord({ culture, ...spec }, S, { groundAt, id: 'house' + (i + 1), seed: seed * 7919 + i * 104729, quality })));
  (desc.streets || []).forEach((st, i) => {
    const p = planStreet({ id: 'street' + (i + 1), ...st }, S, { groundAt, seed: seed + i * 7, culture, quality });
    recs.push(...p.houses); fences.push(...p.fences); props.push(...p.props); world.push(...p.lanes);
  });
  // farms: the gate faces the nearest street, a track runs to it, a hay store stands by the gate (never in the field)
  const roads = (desc.streets || []).map(st => ({ pts: [st.from, st.to], width: st.width ?? 5 }));
  (desc.farms || []).forEach((fm, i) => {
    const F = planFarm(fm, { roads, fence: fm.fence || 'wood', store: fm.store === false ? null : fm.store || { kind: 'haystore' } }, S);
    fences.push(...F.fences);
    if (!F.gate) return;
    props.push({ kind: 'farmgate', at: F.gate.at, facing: F.gate.facing });
    const g = groundAt || (() => 0), [a, b] = [F.track.pts[0], F.track.pts[F.track.pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > 0.5) world.push(trackPiece(a, b, F.track.width, g));
    if (F.store?.ok) recs.push(houseRecord({ ...F.store.spec, seed: seed * 31 + i }, S, { groundAt, id: 'farm' + (i + 1) + '-store', quality }));
  });
  const ctxG = { groundAt: groundAt || (() => 0) };
  const houses = recs.map(({ house, ctx }) => {
    const d = describeHouse(house, S, ctx);
    boxes.push(...houseBoxes(house, S));
    return { house, ctx, parts: d.parts, look: d.look, smoke: d.smoke.map(([x, y, z]) => { const [wx, wz] = toWorld(house.at, house.facing, x, z); return [wx, y, wz]; }) };
  });
  for (const f of fences) {
    world.push(...describeFence(f, S, ctxG));
    const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], y = ctxG.groundAt((f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2);
    const F = S.fences[f.kind] || S.fences.wood;
    boxes.push({ kind: 'fence', at: [r3((f.a[0] + f.b[0]) / 2), r3((f.a[1] + f.b[1]) / 2)], w: F.w ?? 0.2, d: r3(Math.hypot(dx, dz)), yaw: r3(Math.atan2(dx, dz)), y0: r3(y - 0.05), y1: r3(y + (F.h ?? 1)) });
  }
  for (const p of props) {
    const parts = describeProp(p, S, ctxG);
    if (!parts) continue;
    world.push(...parts);
    const c = S.colliders[p.kind];
    if (c) { const y = p.y ?? ctxG.groundAt(p.at[0], p.at[1]); boxes.push({ kind: p.kind, at: p.at, w: c[0], d: c[1], yaw: r3(p.facing || 0), y0: r3(y), y1: r3(y + c[2]) }); }
  }
  for (const b of desc.bridges || []) {
    const d = describeBridge(b, S);
    world.push(...d.parts); boxes.push(...d.boxes); bridges.push({ deck: d.deck, width: d.width, length: d.length });
  }
  return { houses, world, boxes, bridges };
}

/** A farm track: packed earth following the ground from a to b (one piece, like a lane). */
function trackPiece(a, b, width, g) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
  const at = u => [a[0] + dx * u / L, a[1] + dz * u / L];
  const prof = [...us.map(u => [r3(u), r3(g(...at(u)) + 0.04)]), ...us.slice().reverse().map(u => [r3(u), r3(g(...at(u)) - 0.4)])];
  return { s: 'prism', m: 'fieldstone', t: '#a89880', top: ['cobbles', '#b09c80'], pts: prof, h: r3(width), p: [r3(a[0]), 0, r3(a[1])], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag: 'track' };
}

/** Is a point inside a box (from L.boxes)? (handy for a quick collision check / tests) */
export function insideBox(b, x, z, y = null) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = x - b.at[0], oz = z - b.at[1];
  const lx = ox * c - oz * s, lz = ox * s + oz * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(lz) <= b.d / 2 && (y == null || (y >= b.y0 && y <= b.y1));
}

/**
 * A farm field's fence, gate, track and barn (owner #179, 2026-11-29: "farm is still cut off from the road, and a tent
 * inside the farm isn't right"). The layout rule, for any game: the gate is where the fence comes nearest a road; a
 * track runs straight from the gate to that road; the fence goes all the way round with a 3.2 m gap at the gate (an
 * open field gate stands there); a hay store (or any building spec you pass as `store`) stands outside the fence beside
 * the gate, back from the track, its open side to the track. Nothing is placed inside the field.
 *
 *   const F = planFarm({ at:[x,z], size:[w,d], yaw }, { roads: [{ pts:[[x,z]…], width }], skip(x, z), fence: 'wood', store: { kind: 'haystore' } }, S)
 *   F.fences [{ a, b, kind }]    F.gate { at, facing }  (a 'farmgate' prop)   F.track { pts:[[x,z]…], width }
 *   F.store  { spec, ok }         a houseRecord spec at its spot (ok = false when no spot outside the fence was found)
 * `skip(x, z)` → true drops a fence run there (a road, water, a building in the way). yaw = the field's turn, as a house's.
 */
export function planFarm(field, { roads = [], skip = null, fence = 'wood', store = { kind: 'haystore' }, clear = null } = {}, S = null) {
  const [sx, sz] = field.size, yaw = field.yaw || 0, hx = sx / 2 + 0.6, hz = sz / 2 + 0.6, G = 3.2;
  const W = (lx, lz) => toWorld(field.at, yaw, lx, lz);
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), [a[0] + dx * t, a[1] + dz * t]]; };
  const nearRoad = (x, z) => { let best = [Infinity, null, 0]; for (const r of roads) for (let q = 0; q < r.pts.length - 1; q++) { const [d, p] = segD(x, z, r.pts[q], r.pts[q + 1]); if (d - r.width / 2 < best[0]) best = [d - r.width / 2, p, r.width]; } return best; };
  // the perimeter, corner to corner, in field-local metres (anticlockwise seen from above when yaw = 0)
  const edges = [[[-hx, -hz], [hx, -hz], [0, -1]], [[hx, -hz], [hx, hz], [1, 0]], [[hx, hz], [-hx, hz], [0, 1]], [[-hx, hz], [-hx, -hz], [-1, 0]]];
  let gate = null;
  for (const [ei, [a, b, n]] of edges.entries()) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let u = 3; u <= L - 3; u += 1) {
      const lx = a[0] + (b[0] - a[0]) * u / L, lz = a[1] + (b[1] - a[1]) * u / L, [x, z] = W(lx, lz), [d, p, w] = nearRoad(x, z);
      const score = d + 0.02 * Math.abs(u - L / 2);                    // (a tie goes to the middle of the side)
      if (p && (!gate || score < gate.score)) gate = { d, score, e: ei, u, lx, lz, n, at: [r3(x), r3(z)], road: p, w };
    }
  }
  const fences = [];
  for (const [ei, [a, b]] of edges.entries()) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), cuts = gate && gate.e === ei ? [[gate.u - G / 2, gate.u + G / 2]] : [];
    const n = Math.max(1, Math.round(L / 3));
    for (let q = 0; q < n; q++) {
      let u0 = L * q / n, u1 = L * (q + 1) / n;
      for (const [c0, c1] of cuts) { if (u1 <= c0 || u0 >= c1) continue; if (u0 < c0 && u1 > c0) u1 = c0; else if (u1 > c1 && u0 < c1) u0 = c1; else { u0 = u1; } }
      if (u1 - u0 < 0.4) continue;
      const p0 = W(a[0] + (b[0] - a[0]) * u0 / L, a[1] + (b[1] - a[1]) * u0 / L), p1 = W(a[0] + (b[0] - a[0]) * u1 / L, a[1] + (b[1] - a[1]) * u1 / L);
      if (skip && skip((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
      fences.push({ a: p0, b: p1, kind: fence });
    }
  }
  if (!gate) return { fences, gate: null, track: null, store: null };
  // the gate faces out along the edge's outward normal; its prop's local x runs along the fence
  const [nx, nz] = gate.n, out = W(gate.lx + nx, gate.lz + nz), outward = [out[0] - gate.at[0], out[1] - gate.at[1]];
  const gateFacing = r3(Math.atan2(-outward[0], -outward[1]));         // a house-style facing: its front (−z) looks out
  // the track: from just outside the gate straight to the road's edge (ends inside the road's half width)
  const L = Math.hypot(gate.road[0] - gate.at[0], gate.road[1] - gate.at[1]), ux = (gate.road[0] - gate.at[0]) / (L || 1), uz = (gate.road[1] - gate.at[1]) / (L || 1);
  const pts = [];
  for (let t = 0; t <= Math.max(0, L - gate.w / 4); t += 2) pts.push([r3(gate.at[0] + ux * t), r3(gate.at[1] + uz * t)]);
  pts.push([r3(gate.at[0] + ux * Math.max(0, L - gate.w / 4)), r3(gate.at[1] + uz * Math.max(0, L - gate.w / 4))]);
  const track = { pts, width: 2.6 };
  // the store: outside the fence, beside the gate (either side, 5 m along the fence), its open front to the track
  let st = null;
  if (store && S) {
    const cells = store.kind ? S.landmarks[store.kind].cells : store.cells, D = cells[1] * S.cell, Wd = cells[0] * S.cell;
    // (its front looks along the fence, so its depth runs along the fence and its width away from it)
    // nearest the gate first, then further along the fence either way (to past the corners), then further out
    const ex = edges[gate.e], el = Math.hypot(ex[1][0] - ex[0][0], ex[1][1] - ex[0][1]), tx = (ex[1][0] - ex[0][0]) / el, tz = (ex[1][1] - ex[0][1]) / el;
    const tries = [];
    for (const gapOut of [1.2, 3.5]) for (let k = 0; D / 2 + 2.2 + k * 2.5 < el + 10; k++) for (const sg of [1, -1]) tries.push([sg * (D / 2 + 2.2 + k * 2.5), gapOut]);
    for (const [along, gapOut] of tries) {
      const out = Wd / 2 + gapOut, lx = gate.lx + tx * along + nx * out, lz = gate.lz + tz * along + nz * out;
      const at = W(lx, lz);
      // its open front looks along the fence toward the gate and the track (a hay cart backs straight in)
      const g0 = W(lx - nx * out, lz - nz * out), dir = [gate.at[0] - g0[0], gate.at[1] - g0[1]];
      const facingAlong = r3(Math.atan2(-dir[0], -dir[1]));
      const spec = { ...store, at, facing: facingAlong };
      // never on the track (it may leave the gate at a slant): 1.5 m clear of every point along it
      const onTrack = pts.some(([x, z], k) => k < pts.length - 1 && [0, 0.5].some(t => { const q = pts[Math.min(pts.length - 1, k + 1)], px = x + (q[0] - x) * t, pz = z + (q[1] - z) * t, c = Math.cos(facingAlong), sn = Math.sin(facingAlong), dx = px - at[0], dz = pz - at[1]; return Math.abs(dx * c - dz * sn) < Wd / 2 + 1.5 && Math.abs(dx * sn + dz * c) < D / 2 + 1.5; }));
      if (!onTrack && (!clear || clear(at, facingAlong, Wd, D))) { st = { spec, ok: true }; break; }
    }
    if (!st) st = { spec: null, ok: false };
  }
  return { fences, gate: { at: gate.at, facing: gateFacing }, track, store: st };
}

