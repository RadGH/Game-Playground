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
//                 trade, jetty, chimney, kind, door, yard }],
//     props:   [{ kind, at:[x,z], facing }],  fences: [{ a:[x,z], b:[x,z], kind }],
//     bridges: [{ a:[x,z], b:[x,z], y, kind, width, arch, base, spans, rails }] }
// Facing: a house's front (its door side) looks along (−sin facing, −cos facing); facing 0 = its door faces −z.
import { describeHouse, describeFence, describeProp, describeBridge, rng, pickWeighted } from './describe.js';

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
  for (const [lx, lz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0]]) { const [x, z] = toWorld(at, facing, lx, lz); const y = g(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const doorCell = Math.max(0, Math.min(wc - 1, spec.door ?? (wc <= 2 ? 0 : 1)));
  const doorAt = toWorld(at, facing, -W / 2 + C * (doorCell + 0.5), -D / 2 - 1.1);
  const house = {
    id: spec.id || id, at, w: W, d: D, facing, cells: [wc, dc], storeys, floorY: r3(hi + 0.12), baseY: r3(lo - 0.25),
    style: land ? land.style : spec.style || 'timber', roof: spec.roof ?? 0, plaster: spec.plaster ?? 0,
    door: { cell: doorCell, at: doorAt }, shop: !!spec.shop || !!spec.trade, jetty: !!spec.jetty && storeys > 1, chimney: spec.chimney !== false,
    seed: (spec.seed ?? seed) >>> 0,
  };
  for (const k of ['roofKind', 'trade', 'kind', 'culture', 'ridge', 'pitch']) if (spec[k] != null) house[k] = spec[k];
  const yd = spec.yard === false ? 0 : spec.yard ?? 0;
  const yardMid = toWorld(at, facing, 0, D / 2 + yd / 2);
  const ctx = { quality, streetY: r3(g(doorAt[0], doorAt[1])), yard: yd >= 2.5 ? { d: yd, y: r3(g(yardMid[0], yardMid[1])) } : null };
  return { house, ctx };
}

/** The collision box of a house: its footprint, plinth to roof top. */
export function houseBox(h, S) {
  const top = h.floorY + h.storeys * S.cell, span = Math.min(h.w, h.d);
  return { kind: 'house', id: h.id, at: h.at, w: h.w, d: h.d, yaw: r3(h.facing), y0: h.baseY, y1: r3(top + span / 2 * ROOF_PITCH + 0.6) };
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
  const ctxG = { groundAt: groundAt || (() => 0) };
  const houses = recs.map(({ house, ctx }) => {
    const d = describeHouse(house, S, ctx);
    boxes.push(houseBox(house, S));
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

/** Is a point inside a box (from L.boxes)? (handy for a quick collision check / tests) */
export function insideBox(b, x, z, y = null) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), ox = x - b.at[0], oz = z - b.at[1];
  const lx = ox * c - oz * s, lz = ox * s + oz * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(lz) <= b.d / 2 && (y == null || (y >= b.y0 && y <= b.y1));
}
