// House Kit — the pure "lay out a place" step (no DOM, no three.js): a JSON description of a village / street / a few
// houses / bridges + a seed → every house record, fence, prop, lane and bridge, their parts, and the COLLISION BOXES a
// game needs (rule 22: what blocks you is what is drawn — a server can call this without three.js and get the same
// boxes the browser draws round). js/housekit.js turns the result into one three.js mesh per chunk.
//
//   const L = describeLayout(desc, styles, { groundAt, quality })
//   L.houses   [{ house, ctx, parts, look, smoke }]       house frame parts (js/build.js places them by house.at / facing)
//   L.world    [parts]                                    fences, props, lanes, bridges — world frame
//   L.boxes    [{ kind, id?, at:[x,z], w, d, yaw, y0, y1 }]  oriented boxes: w across the box's own x, d along its z,
//                                                         turned by yaw about +y (the same turn as a house's facing);
//                                                         `under: true` = under a bridge deck (walkers on the deck pass
//                                                         over it: js/bridges.js bodyMeets)
//   L.bridges  [{ deck:[[x,y,z]…], width, length }]       the walked centre line of each bridge
//   L.markets  [{ id, at, size, yaw, centre, stalls, shops }] each market square (for a game: where to put its traders)
//
// A description (all optional, plain JSON):
//   { seed, culture, quality,
//     streets: [{ from:[x,z], to:[x,z], width, sides: 'both'|'left'|'right', culture, seed, yards, props, lamps, market, core }],
//              homes behind front yards (fence + gate + path + garden), terraces in the middle, detached at the ends;
//              market: true = shops with shop fronts behind a paved apron, stalls down the middle (styles.json streetPlan)
//     markets: [{ at:[x,z], size:[w,d], yaw, surface, centre, shops:['back'|'front'|'left'|'right'], culture, seed }]
//              a paved market square: kerb, market cross / well / fountain, rows of stalls, lamps, shop rows (planMarket);
//              streets keep their plots off it. (`squares` is the same list under another name)
//     houses:  [{ at:[x,z], facing, cells:[wide,deep], storeys, style, culture, roof, roofKind, plaster, seed, shop,
//                 trade, jetty, chimney, kind (landmark), type (one-storey type), door, yard, front, shopFront }],
//     props:   [{ kind, at:[x,z], facing }],  fences: [{ a:[x,z], b:[x,z], kind }],
//     farms:   [{ at:[x,z], size:[w,d], yaw, fence, store }]   a fenced field: gate + track to the nearest street + hay store (planFarm)
//     bridges: [{ a:[x,z], b:[x,z], y, kind, width, arch, base, spans, rails }],
//     drives:  [{ pts:[[x,z]…], width, surface }], pads: [{ at, size:[w,d], yaw, surface }]   gravel / concrete / flagstone / earth, kept clear }
// Facing: a house's front (its door side) looks along (−sin facing, −cos facing); facing 0 = its door faces −z.
import { reachBox } from './envelope.js';
import { planWorkyard, tradePropBoxes } from './trades.js';
import { connectRoads, roadParts, roadKeepOut } from './roads.js';
import { describeHouse, describeFence, describeProp, describeBridge, rng, rngFor, pickWeighted, houseForm, houseLook, fitForm, wheelBox, signX, signPost } from './describe.js';
import { isPrefab, prefabBoxes, siteParts } from './frontier.js';
import { isLate, lateBoxes } from './late.js';

const r3 = v => Math.round(v * 1000) / 1000;
const ROOF_PITCH = 1.2;
/** How far a house's roof, overhangs and trims may reach past its walls (m): a new house's walls grown by this must not
 *  touch another house's real reach (js/envelope.js) — eaves 0.65 + a bargeboard, a jetty 0.5 + its beam. */
const REACH = 1.0;
/** A house's real ground reach as a layout box (eaves, gable overhangs, jetty, signs: js/envelope.js reachBox). */
export function houseReachBox(house, S, quality = 'medium') { return reachBox(house, describeHouse(house, S, { quality }).parts, 0, S); }                                                // roof height allowance for a house box (rise / half span)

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
  const fb = spec.frontier ? S.frontier?.buildings?.[spec.frontier] : null;   // H9: a frontier building's defaults (js/frontier.js)
  const [wc, dc] = land ? land.cells : spec.cells || fb?.cells || [spec.wide ?? 3, spec.deep ?? 2];
  const storeys = land ? land.storeys : spec.storeys ?? fb?.storeys ?? 2;
  const W = wc * C, D = dc * C, at = spec.at || [0, 0], facing = spec.facing || 0;
  const g = groundAt || (() => spec.ground ?? 0);
  let lo = Infinity, hi = -Infinity;
  // the whole footprint, about every metre (a bank or a hump between the corners must not poke through the floor)
  const nW = Math.max(2, Math.ceil(W)), nD = Math.max(2, Math.ceil(D));
  for (let i = 0; i <= nW; i++) for (let k = 0; k <= nD; k++) { const [x, z] = toWorld(at, facing, -W / 2 + W * i / nW, -D / 2 + D * k / nD); const y = g(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const doorCell = Math.max(0, Math.min(wc - 1, spec.door ?? (fb?.bays ? Math.min(wc - 1, fb.bays) : wc <= 2 ? 0 : 1)));   // (a frontier building's door beside its roller-door bays)
  const doorAt = toWorld(at, facing, -W / 2 + C * (doorCell + 0.5), -D / 2 - 1.1);
  const house = {
    id: spec.id || id, at, w: W, d: D, facing, cells: [wc, dc], storeys, floorY: r3(hi + 0.12), baseY: r3(lo - 0.25),
    style: spec.style || land?.style || (fb ? 'prefab' : 'timber'), roof: spec.roof ?? 0, plaster: spec.plaster ?? 0,
    door: { cell: doorCell, at: doorAt }, shop: !!spec.shop || !!spec.trade, jetty: !!spec.jetty && storeys > 1, chimney: spec.chimney ?? land?.chimney ?? true,
    seed: (spec.seed ?? seed) >>> 0,
  };
  for (const k of ['roofKind', 'trade', 'kind', 'type', 'culture', 'ridge', 'pitch', 'name', 'wheelSide', 'shopFront', 'front', 'stone', 'roofShape', 'frontier', 'site']) if (spec[k] != null) house[k] = spec[k];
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
  if (isLate(h, S)) return lateBoxes(h, S);                       // R9: a late-age landmark (js/late.js)
  if (isPrefab(h, S)) return prefabBoxes(h, S);                  // H9: a frontier prefab building (js/frontier.js)
  const F = houseForm(h, S), wc = h.cells[0], bay = Math.min(wc, F.openFront || 0);
  const whole = houseBox(h, S);
  // a mill's water wheel and its race stand out past the side wall: a box of their own
  const extra = [];
  const wb = F.wheel ? wheelBox(F.wheel, h.wheelSide || F.wheel.side, h.w, h.d) : null;
  if (wb) { const b = wb, [x, z] = toWorld(h.at, h.facing, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); extra.push({ kind: 'mill wheel', id: h.id, at: [x, z], w: r3(b.x1 - b.x0), d: r3(b.z1 - b.z0), yaw: r3(h.facing), y0: h.baseY, y1: r3(h.floorY + 2 * F.wheel.r) }); }
  // a one-storey shop hangs its sign from a post in front of it (describe.js shopSign): the post is solid
  if (signPost(h, S) && houseLook(h, S).trade) {
    const sz = S.decoSizes.sign, x = signX(h, sz, -h.w / 2 + S.cell * (h.door.cell + 0.5), h.w, h.cells[0]), [px, pz] = toWorld(h.at, h.facing, x, -h.d / 2 - sz.post);
    extra.push({ kind: 'sign post', id: h.id, at: [px, pz], w: sz.postW, d: sz.postW, yaw: r3(h.facing), y0: h.baseY, y1: r3(h.floorY + sz.postH + 0.25) });
  }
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
  return [...out, ...extra];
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
const between = ([lo, hi], r) => lo + r() * (hi - lo);

/** The four corners of an oriented layout box. */
function boxCorners(b) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => toWorld(b.at, b.yaw, sx * b.w / 2, sz * b.d / 2)); }
/** Do two oriented layout boxes overlap on the ground by more than `slack` metres? (separating axes) */
export function boxesOverlap(a, b, slack = 0.02) {
  const A = boxCorners(a), B = boxCorners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = x1 - x2, l = Math.hypot(nx, nz) || 1;
    const pa = A.map(([x, z]) => (x * nx + z * nz) / l), pb = B.map(([x, z]) => (x * nx + z * nz) / l);
    if (Math.max(...pa) <= Math.min(...pb) + slack || Math.max(...pb) <= Math.min(...pa) + slack) return false;
  }
  return true;
}
/**
 * A prop's collision box [wide, deep, tall] (styles.json colliders), or null for walk-through clutter. A market stall
 * and a market cross take theirs from their own sizes (styles.json market), so the box is always what is drawn.
 */
/**
 * A fence run's collision box (every kind is solid: wood, picket, stone, hedge, wire) — the same box layout() gives its
 * own fences, for a game that lays its fences out itself (Oathwild's towns and farms, owner #254 2026-12-03: "fences
 * have no collision"). f = { a: [x, z], b: [x, z], kind } → { kind: 'fence', at, w (its thickness), d (its length), yaw, y0, y1 }
 */
export function fenceBox(f, S, groundAt = () => 0) {
  const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], y = groundAt((f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2);
  const F = S.fences[f.kind] || S.fences.wood;
  return { kind: 'fence', at: [r3((f.a[0] + f.b[0]) / 2), r3((f.a[1] + f.b[1]) / 2)], w: F.w ?? 0.2, d: r3(Math.hypot(dx, dz)), yaw: r3(Math.atan2(dx, dz)), y0: r3(y - 0.05), y1: r3(y + (F.h ?? 1)) };
}
export function colliderOf(kind, S) {
  if (kind === 'marketstall') { const T = S.market.stall; return [T.w, T.d, T.roof[0]]; }
  if (kind === 'marketcross') { const X = S.market.cross; return [r3(X.steps[0] * 2), r3(X.steps[0] * 2), r3(X.step * X.steps.length + 0.3 + X.shaft + 1.3)]; }
  return S.colliders[kind] || null;
}
/** The ground footprint [wide, deep] of a prop: its collider, else streetPlan.sizes, else a small default. */
function propSize(kind, S) { const c = colliderOf(kind, S); return c ? [c[0], c[1]] : S.streetPlan.sizes[kind] || [1.2, 1.2]; }

/**
 * A street (round 4, owner 2026-11-30: "cramped alleyways with no front yards, houses right up next to the road").
 * Homes stand behind a FRONT YARD (styles.json streetPlan + the culture's `front`): a low fence / hedge / wall along
 * the lane edge with an open gate, a flagstone path from the gate to the door, a garden bed or planter each side.
 * The middle `core` of the street is terraces with alleys a cart wide; beyond it houses stand detached. Every house
 * keeps a fenced back yard with the culture's clutter (one fence between two neighbours, never two). A `market: true`
 * street is wider; its houses are shops with shop fronts right behind a paved apron, and stalls stand down the middle.
 * keepOut = layout boxes no plot may touch (a market square and its shops).
 *
 * For a game with its own map (Oathwild, 2026-11-30 — every knob below is optional; a plain straight street is planned
 * exactly as before):
 *   st.pts     [[x, z]…] a curved street (instead of from / to): each house fronts the chord under it, like a real lane
 *   st.cells   { wide, deep, storeys, shop, oneStorey, front, yard } override the culture (and streetPlan.backYard) for
 *              this street — wide / deep / storeys a range [lo, hi] or a weighted table [[value, weight]…]; front / yard
 *              a range in metres; shop / oneStorey a share
 *   st.lane    false = the game draws its own road (no lane piece)
 *   st.startAt metres along the street where the first plot may start
 *   opts.fit(box, info)  → false refuses a spot: info.what = 'plot' (box = front yard + house + back yard; info.house /
 *              info.front / info.back are the three boxes, info.u, info.side) or 'prop' (a lamp or street prop, info.kind).
 *              A refused plot moves on a metre (a river bank, another street, a hill too steep, the game's own things)
 *   opts.coreAt(x, z)  → true where houses stand in terraces (the game's town middle) — instead of the street's middle share
 * A house that rolls one storey always takes a one-storey type (cottage / workshop / long house — owner #182).
 * Each house record carries `plot`: { street, side, front, yard, gate: [x, z] (null on a market street), path: [door, gate] }.
 */
export function planStreet(st, S, { groundAt = null, seed = 1, culture = null, quality = 'medium', keepOut = [], fit = null, coreAt = null, reach = [] } = {}) {
  const C = S.cell, SP = S.streetPlan, MS = SP.marketStreet;
  const cul = S.cultures[st.culture || culture] || S.cultures[Object.keys(S.cultures).find(k => !k.startsWith('_'))];
  const cultureId = Object.keys(S.cultures).find(k => S.cultures[k] === cul);
  const r = rng(((st.seed ?? seed) * 2654435761) >>> 0 || 1), g = groundAt || (() => 0);
  const market = !!st.market;
  const line = st.pts ? polyline(st.pts) : null;
  const [ax, az] = line ? st.pts[0] : st.from, dx = line ? 0 : st.to[0] - ax, dz = line ? 0 : st.to[1] - az, L = line ? line.len : Math.hypot(dx, dz);
  const ux = line ? 0 : dx / L, uz = line ? 0 : dz / L, px = uz, pz = -ux, lw = st.width ?? (market ? MS.width : SP.lane);
  // a point `lat` metres to the side of the street at u (straight: the old maths, exactly)
  const along = (u, lat) => { if (!line) return [r3(ax + ux * u + px * lat), r3(az + uz * u + pz * lat)]; const p = line.at(u); return [r3(p.x + p.tz * lat), r3(p.z - p.tx * lat)]; };
  // the way the street runs under a plot from u0 to u1 (a curve: the chord), and a point beside its middle
  const dirOf = (u0, u1) => { if (!line) return [ux, uz]; const a = line.at(u0), b = line.at(u1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / l, (b.z - a.z) / l]; };
  const beside = (u0, u1, lat) => { if (!line) return along((u0 + u1) / 2, lat); const m = line.at((u0 + u1) / 2), [tx, tz] = dirOf(u0, u1); return [r3(m.x + tz * lat), r3(m.z - tx * lat)]; };
  const out = { houses: [], fences: [], props: [], lanes: [], plots: [] };
  const sides = st.sides === 'left' ? [-1] : st.sides === 'right' ? [1] : [1, -1];
  const ov = st.cells || {};
  const pickC = (v, fb) => { const x = v ?? fb; if (!Array.isArray(x[0])) return pickRange(x, r); let t = r() * x.reduce((a, [, w]) => a + w, 0); for (const [val, w] of x) if ((t -= w) <= 0) return val; return x[x.length - 1][0]; };
  const frontR = (ov.front || cul.front || SP.front).map(v => Math.max(SP.frontMin, v));
  const alleyR = cul.alley.map(v => Math.max(SP.alleyMin, v));
  const core = st.core ?? (market ? 1 : SP.core);
  const shopShare = ov.shop ?? cul.shop, oneShare = ov.oneStorey ?? cul.oneStorey ?? 0;
  const blocked = (x, z) => keepOut.some(b => insideBox(b, x, z));
  const propOk = (kind, at, facing) => { if (blocked(...at)) return false; if (!fit) return true; const [w, d] = propSize(kind, S); return fit({ at, w, d, yaw: facing }, { what: 'prop', kind }) !== false; };
  const doors = { 1: [], '-1': [] };                                   // where each side's paths / doors meet the lane (u)
  const facingOf = (s, [tx, tz] = [ux, uz]) => Math.atan2(s * tz, s * -tx);   // a house on side s: its door looks back across the lane
  let n = 0;
  for (const s of sides) {
    let u = st.startAt ?? 1 + r() * 2, lastEnd = -Infinity;
    while (u < L - 4) {
      // (after a refused plot the next one starts a metre on: never closer than a cart's width to the last house)
      if (u - lastEnd > 0.01 && u - lastEnd < SP.alleyMin) u = lastEnd + SP.alleyMin;
      const inCore = coreAt ? !!coreAt(...along(u, 0)) : Math.abs(u - L / 2) < core * L / 2;
      const run = inCore ? pickRange(SP.terrace, r) : 1;
      const fy = market ? MS.apron : r3(between(frontR, r));            // one front line for a whole terrace
      const frontKind = market ? null : pickWeighted(cul.frontFence, r); // and one front fence
      let placed = 0, moved = false, terr = null, prevRec = null, prevDir = null;
      for (let k = 0; k < run && u < L - 4; k++) {
        // a terrace (owner 2026-11-30, roofs clipping at the corners): one depth, one height, one jetty line and one roof
        // pitch for the whole row, so the roofs meet end to end at each party wall (describe.js party, js/envelope.js)
        const wc = pickC(ov.wide, cul.wide), dc = terr ? (pickC(ov.deep, cul.deep), terr.dc) : pickC(ov.deep, cul.deep), W = wc * C, D = dc * C;
        if (u + W > L - 0.5) { u = L; break; }
        const yd = st.yards === false ? 0 : pickRange(ov.yard || SP.backYard, r);
        const dir = dirOf(u, u + W), facing = facingOf(s, dir), xAlong = dir[0] * Math.cos(facing) - dir[1] * Math.sin(facing);
        // (on a bend the next house turns: it cannot share a flat party wall — the terrace ends here, an alley follows)
        if (prevDir && Math.abs(Math.atan2(dir[0] * prevDir[1] - dir[1] * prevDir[0], dir[0] * prevDir[0] + dir[1] * prevDir[1])) > 0.01) break;
        const prevSide = xAlong > 0 ? -1 : 1;                            // the end of a house (its local x) toward the one before it
        // the whole plot (front yard + house + back yard) must stay clear of a square / anything kept out
        const plot = { at: beside(u, u + W, s * (lw / 2 + (fy + D + yd) / 2)), w: W, d: fy + D + yd, yaw: facing };
        // (and its walls + the widest overhang clear of every other house's real reach: eaves never meet over an alley,
        // round a bend or across a corner — the row's own previous house shares a party wall and is left out)
        const wallsGrown = { at: beside(u, u + W, s * (lw / 2 + fy + D / 2)), w: W + 2 * REACH, d: D + 2 * REACH, yaw: facing };
        let ok = !keepOut.some(b => boxesOverlap(plot, b)) && !reach.some(q => q.house !== prevRec?.house.id && boxesOverlap(wallsGrown, q, 0.02));
        if (ok && fit) {
          const box = (lat, d) => ({ at: beside(u, u + W, s * lat), w: W, d, yaw: facing });
          ok = fit(plot, { what: 'plot', u, side: s, house: box(lw / 2 + fy + D / 2, D), front: box(lw / 2 + fy / 2, fy), back: yd ? box(lw / 2 + fy + D + yd / 2, yd) : null }) !== false;
        }
        if (!ok) { u += 1; moved = true; break; }
        const centre = beside(u, u + W, s * (lw / 2 + fy + D / 2)), storeys0 = pickC(ov.storeys, cul.storeys), storeys = terr ? terr.storeys : storeys0;
        const spec = {
          at: centre, facing: r3(facing), cells: [wc, dc], storeys: market ? Math.max(MS.minStoreys, storeys) : storeys,
          style: pickWeighted(cul.styles, r), culture: cultureId, roof: Math.floor(r() * 4), plaster: Math.floor(r() * 4),
          seed: Math.floor(r() * 1e6), shop: r() < (market ? MS.shops : shopShare), jetty: r() < cul.jetty, chimney: r() < cul.chimney,
          door: wc <= 2 ? Math.floor(r() * 2) : 1 + Math.floor(r() * (wc - 2)), yard: yd, front: fy,
        };
        if (run > 1) {
          if (!terr) terr = { dc, storeys: spec.storeys, jetty: spec.jetty, pitch: r3(SP.terracePitch[0] + r() * (SP.terracePitch[1] - SP.terracePitch[0])) };
          spec.storeys = terr.storeys; spec.jetty = terr.jetty; spec.pitch = terr.pitch;
        }
        if (market && spec.shop) spec.shopFront = true;
        // (a one-storey type in a terrace only when the whole row is one storey: a type never changes the row's height)
        const type = market ? null : oneStoreyType(wc, spec.seed, spec.storeys === 1 ? 1 : terr ? 0 : oneShare);
        if (type) spec.type = type;
        const rec = houseRecord(spec, S, { groundAt: g, id: `${st.id || 'street'}-${s > 0 ? 'r' : 'l'}${n + 1}`, quality });
        // its real reach (a sign, an awning, a jetty, the eaves) must not meet another house's: else the plot moves on
        const rb = { ...houseReachBox(rec.house, S, quality), house: rec.house.id };
        if (reach.some(q => q.house !== prevRec?.house.id && boxesOverlap(rb, q, 0.02))) { u += 1; moved = true; break; }
        n++;
        out.houses.push(rec);
        out.plots.push({ ...plot, house: rec.house.id });
        // the party wall with the house before it in the row (local x sides: this one's toward it, that one's toward this)
        if (prevRec) { rec.house.party = [prevSide]; prevRec.house.party = [...(prevRec.house.party || []), -prevSide]; }
        prevRec = rec; prevDir = dir;
        reach.push(rb);
        const T = (lx, lz) => toWorld(rec.house.at, facing, lx, lz), touch = placed > 0;
        // fences run 0.1 m inside the house's width; between two houses of a terrace only the earlier one's is drawn,
        // and the later one's front / back fences reach across to it
        const xs = touch ? [-prevSide * (W / 2 - 0.1)] : [-W / 2 + 0.1, W / 2 - 0.1];
        const xa = prevSide * (W / 2 + (touch ? 0.1 : -0.1)), xb = -prevSide * (W / 2 - 0.1);
        const run2 = (z, gx, gw, kind) => {                               // a fence from xa to xb along z with a gap gx ± gw/2
          const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
          for (const [a, b] of [[lo, gx - gw / 2], [gx + gw / 2, hi]]) if (b - a > 0.3) out.fences.push({ a: T(a, z), b: T(b, z), kind });
        };
        const doorX = -W / 2 + C * (rec.house.door.cell + 0.5);
        rec.plot = { street: st.id || null, side: s, front: fy, yard: yd, gate: null, path: null };
        // the back yard: fences on its open sides, a gate in the far one, clutter inside
        if (yd) {
          const fk = pickWeighted(cul.fences, r), z0 = D / 2, z1 = D / 2 + yd;
          for (const x of xs) out.fences.push({ a: T(x, z0), b: T(x, z1), kind: fk });
          run2(z1, 0, 1.6, fk);
          if (st.props !== false) {
            const many = 1 + (W >= 9 && r() < 0.6 ? 1 : 0);
            for (let i = 0; i < many; i++) {
              const kind = pickWeighted(cul.yard, r), lx = -W / 2 + W * (i + 0.5) / many + (r() - 0.5) * 0.8;
              const box = colliderOf(kind, S);
              if (box && (box[0] > W / many - 0.6 || box[1] > yd - 1.2)) continue;       // would not fit in its share of the yard
              out.props.push({ kind, at: T(lx, z0 + yd * 0.55), facing: r3(facing + (r() - 0.5) * 0.4) });
            }
          }
        }
        if (market) {
          // a shop front: a paved apron from the lane to the counters (the house's own shop front does the rest)
          out.lanes.push(stripPiece(T(-W / 2 + 0.01, -D / 2 - fy / 2), T(W / 2 - 0.01, -D / 2 - fy / 2), fy, g, cul.lane, 'apron', 0.05));
          if (spec.shop && st.props !== false && r() < 0.5) out.props.push({ kind: r() < 0.5 ? 'barrel' : 'sacks', at: T(xb * 0.98, -D / 2 - fy + 0.45), facing: r3(facing) });
        } else {
          // the front yard: a fence / hedge / low wall on the lane edge with an open gate at the path, the path to the
          // door, a garden bed / planter / bench each side of the path
          const fk = frontKind, fw = S.fences[fk]?.w ?? 0.2, zf = -D / 2 - fy + Math.max(0.15, fw / 2 + 0.05);
          run2(zf, doorX, SP.gate + (fk === 'picket' ? 0 : fw * 0.6), fk);
          for (const x of xs) out.fences.push({ a: T(x, -D / 2 - 0.02), b: T(x, zf), kind: fk });
          out.props.push({ kind: 'yardgate', at: T(doorX, zf), facing: r3(facing), w: SP.gate });
          out.lanes.push(stripPiece(T(doorX, -D / 2 + 0.05), T(doorX, -D / 2 - fy), SP.pathWidth, g, SP.path, 'path', 0.04));
          rec.plot.gate = T(doorX, -D / 2 - fy); rec.plot.path = [T(doorX, -D / 2 - 0.3), rec.plot.gate];
          doors[s].push(u + W / 2 + doorX * xAlong);
          if (st.props !== false) {
            const near = spec.shop ? (rec.house.storeys === 1 ? 2.0 : 1.6) : 1.3, x0 = Math.min(xa, xb) + 0.25, x1 = Math.max(xa, xb) - 0.25;
            for (const [lo, hi] of [[x0, doorX - near], [doorX + near, x1]]) {
              if (r() >= SP.frontProps) continue;
              const kind = pickWeighted(cul.frontYard, r), [pw, pd] = propSize(kind, S);
              if (pw > hi - lo || pd > fy - 0.9) continue;
              const x = lo < doorX ? lo + pw / 2 + 0.1 : hi - pw / 2 - 0.1;        // (against the side fence, clear of the path)
              out.props.push({ kind, at: T(x, zf + Math.max(0.15, fw / 2 + 0.05) + pd / 2 + 0.1), facing: r3(facing) });
            }
            // a shop puts a barrel or crate out by its door
            if (spec.shop) out.props.push({ kind: r() < 0.5 ? 'barrel' : 'crate', at: T(doorX + (doorX < 0 ? 1 : -1) * 1.05, -D / 2 - 0.55), facing: r3(facing) });
          }
        }
        u += W; placed++; lastEnd = u;
      }
      if (moved) continue;
      if (u >= L - 4) break;
      // the gap after a terrace (an alley a cart wide) or between detached houses, with a street prop in it when it fits
      const gap = inCore ? between(alleyR, r) : between(SP.detached, r);
      if (st.props !== false && u + gap < L - 1) {
        const kind = pickWeighted(cul.street, r), box = colliderOf(kind, S), at = along(u + gap / 2, s * (lw / 2 + 1.4)), f = r3(facingOf(s, dirOf(u, u + gap)));
        if ((!box || Math.max(box[0], box[1]) < gap - 0.6) && propOk(kind, at, f)) out.props.push({ kind, at, facing: f });
      }
      u += gap;
    }
  }
  // market stalls down the middle of a wide market street, facing each side in turn
  if (market && st.props !== false && lw >= MS.stallLane) for (let u = (st.stallEvery ?? MS.stallEvery) / 2, i = 0; u < L - 2; u += st.stallEvery ?? MS.stallEvery, i++) {
    const at = along(u, 0), f = r3(facingOf(i % 2 ? 1 : -1, dirOf(Math.max(0, u - 1), Math.min(L, u + 1))));
    if (propOk('marketstall', at, f)) out.props.push({ kind: 'marketstall', at, facing: f });
  }
  // street lamps every 14 m, alternate sides, on the lane's edge — never at a gate / door
  if (st.lamps !== false) for (let u = 6, i = 0; u < L - 2; u += 14, i++) {
    const s = i % 2 ? -1 : 1, at = along(u, s * (lw / 2 - 0.3));
    if (r() < cul.lamps && !doors[s].some(d => Math.abs(d - u) < 1.6) && propOk(cul.lamp || 'lantern', at, 0)) out.props.push({ kind: cul.lamp || 'lantern', at, facing: 0 });
  }
  // the lane: one piece following the ground along its centre line (no joints to flicker); a curved street: one piece a
  // stretch between its bends
  if (st.lane !== false) {
    if (!line) {
      const nSeg = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: nSeg + 1 }, (_, i) => L * i / nSeg);
      const prof = [...us.map(u => [r3(u), r3(g(...along(u, 0)) + 0.05)]), ...us.slice().reverse().map(u => [r3(u), r3(g(...along(u, 0)) - 0.45)])];
      out.lanes.push({ s: 'prism', m: 'fieldstone', t: '#b8b0a4', top: cul.lane, pts: prof, h: r3(lw), p: [r3(ax), 0, r3(az)], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag: 'lane' });
    } else for (let i = 1; i < st.pts.length; i++) out.lanes.push(stripPiece(st.pts[i - 1], st.pts[i], lw, g, cul.lane, 'lane', 0.05));
  }
  return out;
}

/** A street's centre line as arc length → point + unit tangent. */
function polyline(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = s[s.length - 1];
  const at = u => {
    let i = 1; while (i < pts.length - 1 && s[i] < u) i++;
    const a = pts[i - 1], b = pts[i], l = (s[i] - s[i - 1]) || 1, t = Math.max(0, Math.min(1, (u - s[i - 1]) / l));
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
  };
  return { len, at };
}

const EDGES = ['back', 'front', 'left', 'right'];
/**
 * A market square (owner 2026-11-30: "not a good indicator between houses and marketplaces"). m = { at, size:[w, d],
 * yaw, surface, centre, shops:[edges], culture, seed } — its front edge (local −z, like a house's) meets the street.
 * A paved surface following the ground with a stone kerb round it, a centre piece (market cross / well / fountain),
 * rows of striped market stalls (a gap in the front row is the way in), crates and sacks between them, a lamp at each
 * corner, and along each `shops` edge a row of shop houses behind a paved apron, their shop fronts to the square.
 * Returns { houses (records), props, world (parts), area (boxes a street must keep off), info }.
 * For a game with its own map (Oathwild, 2026-11-30): m.centreAt [lx, lz] moves the centre piece off the middle (a
 * crossroads square keeps its roads through the middle); opts.fit(box, info) → false refuses a stall, clutter, a lamp
 * (info.what = 'prop', info.kind) or a shop house (info.what = 'shop'; box = the house and its apron), as in planStreet.
 * info.stalls lists every stall: { at, facing, behind: [x, z] } — behind = where a trader stands, at the back of it.
 */
export function planMarket(m, S, { groundAt = null, seed = 1, culture = null, quality = 'medium', fit = null, reach = [] } = {}) {
  const M = S.market, SP = S.streetPlan, C = S.cell, [w, d] = m.size || M.size, yaw = m.yaw || 0, at = m.at || [0, 0];
  const cul = S.cultures[m.culture || culture] || S.cultures[Object.keys(S.cultures).find(k => !k.startsWith('_'))];
  const cultureId = Object.keys(S.cultures).find(k => S.cultures[k] === cul);
  const r = rng(((m.seed ?? seed) * 2246822519) >>> 0 || 1), g = groundAt || (() => 0), id = m.id || 'market';
  const T = (lx, lz) => toWorld(at, yaw, lx, lz);
  const surf = M.surfaces[m.surface || M.surface], centreKind = M.centres[m.centre || M.centre];
  if (!surf) throw new Error(`housekit: market surface "${m.surface || M.surface}" (${Object.keys(M.surfaces).join(' / ')})`);
  if (!centreKind) throw new Error(`housekit: market centre "${m.centre || M.centre}" (${Object.keys(M.centres).join(' / ')})`);
  const shops = m.shops ?? M.shops;
  for (const e of shops) if (!EDGES.includes(e)) throw new Error(`housekit: market shops edge "${e}" (${EDGES.join(' / ')})`);
  const out = { houses: [], props: [], world: [], area: [{ at, w: r3(w + 1), d: r3(d + 1), yaw }], info: null };
  // the paving: one sheet on a `strip`-metre grid that follows the ground both ways (no steps between strips), and the
  // kerb round it (its sides go down into the ground, so the sheet's edges never show)
  const nx = Math.max(1, Math.round(w / M.strip)), nz = Math.max(1, Math.round(d / M.strip));
  const V = (i, k) => { const [x, z] = T(-w / 2 + w * i / nx, -d / 2 + d * k / nz); return [r3(x), r3(g(x, z) + M.lift), r3(z)]; };
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const a = V(i, k), b = V(i + 1, k), c = V(i + 1, k + 1), e = V(i, k + 1), p = [r3((a[0] + c[0]) / 2), 0, r3((a[2] + c[2]) / 2)];
    out.world.push({ s: 'tri', m: surf[0], t: surf[1], pts: [a, b, c], p, tag: 'market square' }, { s: 'tri', m: surf[0], t: surf[1], pts: [a, c, e], p, tag: 'market square' });
  }
  const kw = M.kerbW, ky = M.lift + M.kerbUp;
  for (const z of [-d / 2 + kw / 2, d / 2 - kw / 2]) out.world.push(stripPiece(T(-w / 2, z), T(w / 2, z), kw, g, M.kerb, 'kerb', ky));
  for (const x of [-w / 2 + kw / 2, w / 2 - kw / 2]) out.world.push(stripPiece(T(x, -d / 2 + kw), T(x, d / 2 - kw), kw, g, M.kerb, 'kerb', ky));
  // the centre piece
  const [ccx, ccz] = m.centreAt || [0, 0];
  out.props.push({ kind: centreKind, at: T(ccx, ccz), facing: r3(yaw) });
  const cc = colliderOf(centreKind, S) || [2, 2], clearR = Math.max(cc[0], cc[1]) / 2 + M.clear;
  const propOk = (kind, at, facing) => { if (!fit) return true; const [pw, pd] = propSize(kind, S); return fit({ at, w: pw, d: pd, yaw: facing }, { what: 'prop', kind }) !== false; };
  const stallList = [];
  // stalls in rows along each edge, their counters to the middle; the front row leaves the way in open
  const ST = M.stall, rows = [
    { z: d / 2 - M.rowInset, len: w, f: yaw, pos: t => [t, d / 2 - M.rowInset], behind: [0, 1] },
    { z: -d / 2 + M.rowInset, len: w, f: yaw + Math.PI, pos: t => [t, -d / 2 + M.rowInset], behind: [0, -1], door: true },
    { len: d - 2 * M.rowInset - ST.d, f: yaw - Math.PI / 2, pos: t => [-w / 2 + M.rowInset, t], behind: [-1, 0] },
    { len: d - 2 * M.rowInset - ST.d, f: yaw + Math.PI / 2, pos: t => [w / 2 - M.rowInset, t], behind: [1, 0] },
  ];
  let stalls = 0;
  for (const row of rows) {
    const span = row.len - 2 * M.edge - ST.w;
    if (span < 0) continue;
    const count = Math.floor(span / M.pitch) + 1, ts = Array.from({ length: count }, (_, k) => (k - (count - 1) / 2) * M.pitch);
    const ok = ts.map(t => { const [x, z] = row.pos(t); return !(row.door && Math.abs(t) < M.entrance / 2 + ST.w / 2) && Math.hypot(x - ccx, z - ccz) >= clearR + ST.d / 2 && propOk('marketstall', T(x, z), r3(row.f)); });
    ts.forEach((t, k) => {
      if (!ok[k] || (m.stalls != null && stalls >= m.stalls)) return;
      stalls++;
      const [x, z] = row.pos(t);
      out.props.push({ kind: 'marketstall', at: T(x, z), facing: r3(row.f) });
      stallList.push({ at: T(x, z), facing: r3(row.f), behind: T(x + row.behind[0] * (ST.d / 2 + 0.55), z + row.behind[1] * (ST.d / 2 + 0.55)) });
      if (k + 1 < count && ok[k + 1] && r() < M.clutterOdds) {
        const [cx, cz] = row.pos(t + M.pitch / 2), kind = pickWeighted(M.clutter, r), at = T(cx + row.behind[0] * 0.35, cz + row.behind[1] * 0.35), f = r3(row.f + (r() - 0.5) * 0.6);
        if (propOk(kind, at, f)) out.props.push({ kind, at, facing: f });
      }
    });
  }
  // a lamp at each corner
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const at = T(sx * (w / 2 - M.lampInset), sz * (d / 2 - M.lampInset)); if (propOk(cul.lamp || 'lantern', at, 0)) out.props.push({ kind: cul.lamp || 'lantern', at, facing: 0 }); }
  // shop houses along the chosen edges, behind a paved apron, their shop fronts to the square
  const tradeIds = Object.keys(S.trades).filter(k => !k.startsWith('_') && S.trades[k].random !== false);
  let n = 0;
  // (a shop's eaves, gable overhangs and jetty must not reach another row's house at a corner of the square: each house's
  // real reach (js/envelope.js) is kept, a new one is tried against them with its own walls + the widest overhang)
  const placedReach = reach;
  let prevRec = null;
  const reachOf = h => houseReachBox(h, S, quality);
  const clash = (c, W, D, f, joined) => { const b = { at: c, w: W + 2 * REACH, d: D + 2 * REACH, yaw: f }; return placedReach.some(q => !(joined && q.house === prevRec?.house.id) && boxesOverlap(b, q, 0.02)); };
  for (const e of shops) {
    const len = e === 'back' || e === 'front' ? w : d, facing = r3(yaw + { back: 0, front: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[e]);
    const loc = (t, off) => e === 'back' ? [t, d / 2 + off] : e === 'front' ? [-t, -d / 2 - off] : e === 'left' ? [-w / 2 - off, t] : [w / 2 + off, -t];
    const [a0, a1] = [loc(-len / 2, M.apron / 2), loc(len / 2, M.apron / 2)];
    out.world.push(stripPiece(T(...a0), T(...a1), M.apron, g, surf, 'apron', M.lift));
    let t = -len / 2 + 0.2, run = 0, runLen = pickRange(SP.terrace, r), terr = null;
    prevRec = null;
    while (t < len / 2) {
      let wc = pickRange(cul.wide, r);
      const dc0 = pickRange(cul.deep, r), dc = terr ? terr.dc : dc0, D = dc * C;
      // (the widest house up to the one picked that fits what is left of the edge — and, with a game's fit(), its ground)
      const fits = k => t + k * C <= len / 2 - 0.2 && !clash(T(...loc(t + k * C / 2, M.apron + D / 2)), k * C, D, facing, run > 0) && (!fit || fit({ at: T(...loc(t + k * C / 2, (M.apron + D) / 2)), w: k * C, d: r3(M.apron + D), yaw: facing }, { what: 'shop', edge: e }) !== false);
      while (wc >= 2 && !fits(wc)) wc--;
      if (wc < 2) { if (t + 2 * C > len / 2 - 0.2) break; t += 1; run = 0; terr = null; prevRec = null; continue; }
      const storeys0 = Math.max(SP.marketStreet.minStoreys, pickRange(cul.storeys, r));
      const spec = {
        at: null, facing, cells: [wc, dc], storeys: terr ? terr.storeys : storeys0,
        style: pickWeighted(cul.styles, r), culture: cultureId, roof: Math.floor(r() * 4), plaster: Math.floor(r() * 4), seed: Math.floor(r() * 1e6),
        shop: true, shopFront: true, trade: tradeIds[Math.floor(r() * tradeIds.length)], jetty: r() < cul.jetty, chimney: r() < cul.chimney,
        door: wc <= 2 ? Math.floor(r() * 2) : 1 + Math.floor(r() * (wc - 2)), yard: 0,
      };
      // a shop row is a terrace: one depth, height, jetty line and roof pitch, party walls between (as planStreet)
      if (!terr) terr = { dc, storeys: spec.storeys, jetty: spec.jetty, pitch: r3(SP.terracePitch[0] + r() * (SP.terracePitch[1] - SP.terracePitch[0])) };
      spec.jetty = terr.jetty; spec.pitch = terr.pitch;
      // (its real reach — eaves, sign, awning — clear of every other house's; else a narrower one, else a metre on)
      let rec = null, rb = null, W = 0;
      for (let k = wc; k >= 2 && !rec; k--) {
        if (k < wc && !fits(k)) continue;
        W = k * C;
        const sp = { ...spec, at: T(...loc(t + W / 2, M.apron + D / 2)), cells: [k, dc], door: Math.min(spec.door, k - 1) };
        const rc = houseRecord(sp, S, { groundAt: g, id: `${id}-${e}${n + 1}`, quality }), b = { ...reachOf(rc.house), house: rc.house.id };
        if (!placedReach.some(q => q.house !== prevRec?.house.id && boxesOverlap(b, q, 0.02))) { rec = rc; rb = b; }
      }
      if (!rec) { t += 1; run = 0; terr = null; prevRec = null; continue; }
      n++;
      out.houses.push(rec);
      if (prevRec) { rec.house.party = [-1]; prevRec.house.party = [...(prevRec.house.party || []), 1]; }   // (t runs along local +x)
      prevRec = rec;
      placedReach.push(rb);
      out.area.push({ at: rec.house.at, w: r3(W + 1), d: r3(D + 1), yaw: facing });
      t += W;
      if (++run >= runLen) { t += between([SP.alleyMin, SP.alleyMin + 1.2], r); run = 0; runLen = pickRange(SP.terrace, r); terr = null; prevRec = null; }
    }
  }
  out.info = { id, at, size: [w, d], yaw: r3(yaw), centre: centreKind, centreAt: T(ccx, ccz), stalls, shops: out.houses.length, stallList };
  return out;
}

/** Everything a description makes, as parts + collision boxes (see the top of this file). */
export function describeLayout(desc, S, { groundAt = null, quality = desc.quality || 'medium', bounds = null } = {}) {
  const seed = desc.seed ?? 1, culture = desc.culture || null;
  // the roads first (owner 2026-11-30: "No stray roads"): every street end meets a street, a square, a bridge or the
  // plot's edge (js/roads.js); houses, yards and props are planned after, off every lane, junction and connector
  const net = connectRoads(desc, S, { bounds });
  const recs = [], fences = [...(desc.fences || [])], props = [...(desc.props || [])], world = [], boxes = [], bridges = [], siteBoxesOut = [];
  (desc.houses || []).forEach((spec, i) => recs.push(houseRecord({ culture, ...spec }, S, { groundAt, id: 'house' + (i + 1), seed: seed * 7919 + i * 104729, quality })));
  // market squares first: their paving, stalls and shop rows are kept clear by every street's plots
  const roadBoxes = roadKeepOut(net, 0.3, S);
  const keepOut = [...roadBoxes], markets = [], reach = [];                     // reach: every planned house's real roof reach (no eaves meet)
  // drives and pads (2026-12-01, settlement presets): flat gravel / concrete / flagstone surfaces no plot or prop is
  // laid on — a home's driveway, a fuel forecourt, a farmyard. drives: [{ pts:[[x,z]…], width, surface }], pads:
  // [{ at:[x,z], size:[w,d], yaw, surface }]; surface = a key of PAVING (gravel default) or its own [atlas look, tint]
  const gA = groundAt || (() => 0);
  for (const dv of desc.drives || []) for (let k = 0; k < dv.pts.length - 1; k++) {
    const p = dv.pts[k], q = dv.pts[k + 1], Ls = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (Ls < 0.05) continue;
    world.push(stripPiece(p, q, dv.width ?? 3.4, gA, pavingOf(dv.surface), 'drive', 0.045));
    keepOut.push({ at: [r3((p[0] + q[0]) / 2), r3((p[1] + q[1]) / 2)], w: r3((dv.width ?? 3.4) + 0.4), d: r3(Ls), yaw: r3(Math.atan2(q[0] - p[0], q[1] - p[1])), drive: true });
    // the bend into the next run (Deepmark D11: "a jog in the Saltreach road"): two straight runs meeting at an angle left a
    // wedge of bare ground on the outside of every bend (0.7 m across at 20° on a 4.2 m road). A short run along the
    // bisector, centred on the knot and a hair lower, covers it (its half-length ≥ half the width × sin(half the turn)).
    const r = dv.pts[k + 2];
    if (r) {
      const a1 = Math.atan2(q[0] - p[0], q[1] - p[1]), a2 = Math.atan2(r[0] - q[0], r[1] - q[1]);
      const turn = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
      if (turn > 0.02 && turn < 2.4 && Math.hypot(r[0] - q[0], r[1] - q[1]) >= 0.05) {
        const w = dv.width ?? 3.4, h = w / 2 * Math.sin(turn / 2) + 0.15, bx = Math.sin(a1) + Math.sin(a2), bz = Math.cos(a1) + Math.cos(a2), bl = Math.hypot(bx, bz) || 1;
        world.push(stripPiece([q[0] - bx / bl * h, q[1] - bz / bl * h], [q[0] + bx / bl * h, q[1] + bz / bl * h], w, gA, pavingOf(dv.surface), 'drive-joint', 0.04));
      }
    }
  }
  for (const pd of desc.pads || []) {
    const [w, d] = pd.size, a = toWorld(pd.at, pd.yaw || 0, 0, -d / 2), b = toWorld(pd.at, pd.yaw || 0, 0, d / 2);
    world.push(stripPiece(a, b, w, gA, pavingOf(pd.surface), 'pad', 0.035));
    keepOut.push({ at: pd.at, w, d, yaw: r3(pd.yaw || 0), pad: true });
  }
  [...(desc.markets || []), ...(desc.squares || [])].forEach((m, i) => {
    // (its shops and stalls keep off every road but its own way in)
    const offRoad = b => !roadBoxes.some(rb => rb.street !== `market${i + 1}-way` && boxesOverlap(b, rb, 0.02));
    const P = planMarket({ id: 'market' + (i + 1), ...m }, S, { groundAt, seed: seed + i * 13, culture, quality, reach, fit: m.fit === false ? null : (b, info) => info.what === 'prop' && (info.kind === 'marketstall' || info.kind === 'lantern') ? true : offRoad(b) });
    recs.push(...P.houses); props.push(...P.props); world.push(...P.world); keepOut.push(...P.area); markets.push(P.info);
  });
  // farms: the gate faces the nearest street, a track runs to it, a hay store stands by the gate (never in the field);
  // planned before the streets, so no street plot is laid over a field, its track or its store
  const roads = net.streets.map(st => ({ pts: st.pts, width: st.width }));
  const workyards = [];
  // workyards (js/trades.js, 2026-11-30): a trade's or a farm's plot — its building and yard pieces; kept clear by the streets
  (desc.workyards || []).forEach((w, i) => {
    const P = planWorkyard({ seed: seed * 17 + i, ...w }, S);
    P.houses.forEach((spec, k) => recs.push(houseRecord({ culture, ...spec }, S, { groundAt, id: 'yard' + (i + 1) + (k ? '-' + k : ''), quality })));
    props.push(...P.props); keepOut.push(P.box); workyards.push(P.info);
  });
  (desc.farms || []).forEach((fm, i) => {
    const F = planFarm(fm, { roads, fence: fm.fence || 'wood', store: fm.store === false ? null : fm.store || { kind: 'haystore' }, clear: (at, yaw, w, d) => !keepOut.some(b => boxesOverlap({ at, w: w + 1, d: d + 1, yaw }, b)) }, S);
    fences.push(...F.fences);
    keepOut.push({ at: fm.at, w: r3(fm.size[0] + 2), d: r3(fm.size[1] + 2), yaw: r3(fm.yaw || 0) });
    if (!F.gate) return;
    props.push({ kind: 'farmgate', at: F.gate.at, facing: F.gate.facing });
    const g = groundAt || (() => 0), [a, b] = [F.track.pts[0], F.track.pts[F.track.pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > 0.5) { world.push(trackPiece(a, b, F.track.width, g)); keepOut.push({ at: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2)], w: r3(F.track.width + 1), d: r3(L + 1), yaw: r3(Math.atan2(b[0] - a[0], b[1] - a[1])) }); }
    if (F.store?.ok) { const st = houseRecord({ ...F.store.spec, seed: seed * 31 + i }, S, { groundAt, id: 'farm' + (i + 1) + '-store', quality }); recs.push(st); keepOut.push({ ...houseBox(st.house, S), w: st.house.w + 1, d: st.house.d + 1 }); }
  });
  net.streets.forEach((st, i) => {
    if (st.houses === false) return;
    const { pts, ...rest } = st, line = pts.length === 2 ? { from: pts[0], to: pts[1] } : { pts };
    const p = planStreet({ ...rest, ...line, lane: false }, S, { groundAt, seed: seed + i * 7, culture, quality, keepOut: keepOut.filter(b => b.street !== st.id), reach, coreAt: desc.core ? (x, z) => Math.hypot(x - desc.core.at[0], z - desc.core.at[1]) < desc.core.r : null });
    recs.push(...p.houses); fences.push(...p.fences); props.push(...p.props); world.push(...p.lanes);
    keepOut.push(...p.plots);                                          // (the next street's plots keep off these)
  });
  world.push(...roadParts(net, S, groundAt || (() => 0), { culture: S.cultures[culture] || null }));
  const ctxG = { groundAt: groundAt || (() => 0) };
  const houses = recs.map(({ house, ctx }) => {
    const d = describeHouse(house, S, ctx);
    // H9: a building site (house.site) — its stakes and scaffold join its parts (the stage is the material's per-house clip,
    // js/frontier.js siteState); its colliders change by stage (siteBoxes), so they are kept apart from the town's boxes
    if (house.site) { d.parts = [...d.parts, ...siteParts(house, S)]; siteBoxesOut.push({ id: house.id, boxes: houseBoxes(house, S) }); }
    else boxes.push(...houseBoxes(house, S));
    return { house, ctx, parts: d.parts, look: d.look, smoke: d.smoke.map(([x, y, z]) => { const [wx, wz] = toWorld(house.at, house.facing, x, z); return [wx, y, wz]; }) };
  });
  for (const f of fences) {
    world.push(...describeFence(f, S, ctxG));
    boxes.push(fenceBox(f, S, ctxG.groundAt));
  }
  for (const p of props) {
    const parts = describeProp(p, S, ctxG);
    if (!parts) continue;
    world.push(...parts);
    const tb = tradePropBoxes(p, p.y ?? ctxG.groundAt(p.at[0], p.at[1]));   // trade / farm pieces: their own colliders (js/trades.js)
    if (tb) { boxes.push(...tb); continue; }
    const c = colliderOf(p.kind, S);
    if (c) { const y = p.y ?? ctxG.groundAt(p.at[0], p.at[1]); boxes.push({ kind: p.kind, at: p.at, w: c[0], d: c[1], yaw: r3(p.facing || 0), y0: r3(y), y1: r3(y + c[2]) }); }
  }
  for (const b of desc.bridges || []) {
    const d = describeBridge(b, S);
    world.push(...d.parts); boxes.push(...d.boxes); bridges.push({ deck: d.deck, width: d.width, length: d.length });
  }
  return { houses, world, boxes, workyards, bridges, markets, roads: net, sites: siteBoxesOut };
}

/** The surfaces a drive or a pad is laid with: [atlas look, tint]. dirt / peat / pebble (2026-12-09, Deepmark D7: a
 *  country road that reads as packed earth or grey gravel from above, not as the warm cobbles of a town lane). */
export const PAVING = { gravel: ['cobbles', '#c4b8a4'], concrete: ['stone', '#dcdad4'], flagstone: ['flagstones', '#d8d4cc'], earth: ['cobbles', '#b09c80'], dirt: ['plaster', '#b39a78'], peat: ['plaster', '#8a7a66'], pebble: ['cobble-river', '#c8c4ba'] };
/** A drive's or a pad's top: a PAVING key, or its own [atlas look, tint] (unknown keys: gravel). */
export const pavingOf = s => (Array.isArray(s) && s.length === 2 ? s : PAVING[s] || PAVING.gravel);
/** A farm track: packed earth following the ground from a to b (one piece, like a lane). */
function trackPiece(a, b, width, g) { return stripPiece(a, b, width, g, ['cobbles', '#b09c80'], 'track', 0.04, '#a89880'); }
/** A paved strip (a path, an apron, a square's paving, a kerb) following the ground from a to b, `width` across, its
 *  top `lift` over the ground, laid with top = [look, tint]; one piece, so it has no joints to flicker. */
function stripPiece(a, b, width, g, top, tag, lift = 0.04, side = '#b8b0a4') {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 0.01, n = Math.max(2, Math.ceil(L / 2)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
  const at = u => [a[0] + dx * u / L, a[1] + dz * u / L];
  const prof = [...us.map(u => [r3(u), r3(g(...at(u)) + lift)]), ...us.slice().reverse().map(u => [r3(u), r3(g(...at(u)) - 0.4)])];
  return { s: 'prism', m: 'fieldstone', t: side, top, pts: prof, h: r3(width), p: [r3(a[0]), 0, r3(a[1])], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag };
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
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // the gate's edge is two stretches, each cut into whole ~3 m bays ending AT the gate posts (Oathwild #256,
    // 2026-12-03: "the fence doesn't meet the crop gates" — a short bay by the gate was dropped, or skipped as near the
    // road, leaving a hole beside the post); the bays touching the gate are never skipped
    const spans = gate && gate.e === ei ? [[0, Math.max(0, gate.u - G / 2), 'end'], [Math.min(L, gate.u + G / 2), L, 'start']] : [[0, L, null]];
    for (const [s0, s1, gateAt] of spans) {
      const SL = s1 - s0;
      if (SL < 0.3) continue;
      const n = Math.max(1, Math.round(SL / 3));
      for (let q = 0; q < n; q++) {
        const u0 = s0 + SL * q / n, u1 = s0 + SL * (q + 1) / n;
        const byGate = (gateAt === 'end' && q === n - 1) || (gateAt === 'start' && q === 0);
        const p0 = W(a[0] + (b[0] - a[0]) * u0 / L, a[1] + (b[1] - a[1]) * u0 / L), p1 = W(a[0] + (b[0] - a[0]) * u1 / L, a[1] + (b[1] - a[1]) * u1 / L);
        if (!byGate && skip && skip((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
        fences.push({ a: p0, b: p1, kind: fence, ...(byGate ? { gate: true } : {}) });
      }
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


/**
 * Roads laid cell by cell on a square grid (Crownmarch, 2026-12-17: "roads are drawn pieces on the grid"): every road
 * cell paved its whole width, as few pieces as possible — each run of cells along x is one strip, the cells left over
 * (a road going north–south) are strips along z — so no two pieces overlap (no flicker) and a turn or a crossing
 * closes without a gap. A strip's top follows the ground along it and stands on the higher side across it (never
 * buried on a slope), its kerb going down into the ground.
 *   describeGridRoads({ cells: [[i, j]…], cell: 4, origin: [minX, minZ], surface: 'earth' | PAVING key | [look, tint], lift }, groundAt)
 *   → parts (world frame) for kit.addParts / build({ grid: { roads } })
 */
export function describeGridRoads(spec = {}, groundAt = null) {
  const g = groundAt || (() => 0), cell = spec.cell ?? 4, [ox, oz] = spec.origin ?? [0, 0], lift = spec.lift ?? 0.06;
  const top = pavingOf(spec.surface || 'earth'), key = (i, j) => i + ',' + j;
  const set = new Set((spec.cells || []).map(([i, j]) => key(i, j))), used = new Set(), parts = [];
  const strip = (i0, j0, n, alongX) => {
    // centre line from the first cell's outer edge to the last's; height = the highest ground across the strip
    const L = n * cell, us = []; for (let u = 0; u <= L + 1e-6; u += cell / 2) us.push(u);
    const at = (u, v) => (alongX ? [ox + i0 * cell + u, oz + (j0 + 0.5) * cell + v] : [ox + (i0 + 0.5) * cell + v, oz + j0 * cell + u]);
    const half = cell / 2 - 0.05;
    const yTop = us.map(u => Math.max(g(...at(u, -half)), g(...at(u, 0)), g(...at(u, half))) + lift);
    const yLow = us.map(u => Math.min(g(...at(u, -half)), g(...at(u, 0)), g(...at(u, half))) - 0.35);
    const a = at(0, 0), b = at(L, 0), dx = b[0] - a[0], dz = b[1] - a[1];
    const prof = [...us.map((u, k) => [r3(u), r3(yTop[k])]), ...us.slice().reverse().map((u, k) => [r3(u), r3(yLow[us.length - 1 - k])])];
    parts.push({ s: 'prism', m: 'fieldstone', t: '#a89880', top, pts: prof, h: r3(cell), p: [r3(a[0]), 0, r3(a[1])], r: [-Math.PI / 2, r3(Math.atan2(dx, dz) - Math.PI / 2), 0], tag: 'grid road' });
  };
  const cells = [...set].map(k => k.split(',').map(Number)).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  // runs along x (two cells or more)
  for (const [i, j] of cells) {
    if (used.has(key(i, j)) || set.has(key(i - 1, j)) && !used.has(key(i - 1, j))) continue;
    let n = 1; while (set.has(key(i + n, j))) n++;
    if (n < 2) continue;
    for (let k = 0; k < n; k++) used.add(key(i + k, j));
    strip(i, j, n, true);
  }
  // what is left: runs along z
  for (const [i, j] of [...cells].sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
    if (used.has(key(i, j))) continue;
    let n = 1; while (set.has(key(i, j + n)) && !used.has(key(i, j + n))) n++;
    for (let k = 0; k < n; k++) used.add(key(i, j + k));
    strip(i, j, n, false);
  }
  return parts;
}
