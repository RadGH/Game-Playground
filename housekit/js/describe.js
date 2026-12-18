// House Kit — the pure "describe a house" step (no DOM, no three.js, no files). A house record (the same one Oathwild's
// town planner makes: js/world/town.js) plus the style data (data/styles.json) gives a flat list of PARTS: Kenney wall
// pieces, boxes, triangles, cylinders, quads… each with its place in the house's own frame, the look (atlas texture)
// and the tint it is painted with. js/build.js turns parts into three.js geometry. The review page and the game both
// call describeHouse(), so a house tuned on the page is the house in the game (tests/same-house.test.mjs).
//
//   const d = describeHouse(house, styles, { streetY, yard, quality })
//   d.parts   [{ s: shape, m: look, t: tint, p: [x,y,z], r: [rx,ry,rz], tag, …shape sizes }]   house frame: x along the
//             street (w), z away from it (d), front = -z, y = world height; turned by house.facing about the house centre
//   d.look    what was rolled: style, roof kind, colours, trade, every decoration on/off (the page lists it)
//   d.smoke   [[x,y,z]] chimney tops, house frame
//
//   describeFence(f, styles, ctx) / describeProp(p, styles, ctx) / describeTerraceWall(w, styles)  → parts in WORLD frame
//
// A house record: { at:[x,z], w, d, facing, cells:[wc,dc], storeys, floorY, baseY, style, roof, plaster, door:{cell,
// at}, shop, jetty, chimney, seed } + optional { trade, kind (a landmark: inn|tower|smithy|chapel|stable|shed|haystore),
// type (a one-storey house type: cottage|longhouse|workshop), culture, roofKind, ridge, pitch }.

import { houseStone, stoneDef, stoneStyles, restoneParts } from './stones.js';
import { roofShapeOf, pickRoofShape, describeRoofShape, roofDressing } from './roofs.js';
import { TRADE_PROPS } from './trades.js';
import { describeMoreBridge, isMoreBridge } from './bridges.js';   // the extra bridge kinds (covered, trestle, footbridge, stepping, ford, viaduct, humpback, drawbridge, culvert)
import { describePrefab, isPrefab } from './frontier.js';
import { describeLate, isLate } from './late.js';                 // R9 (2026-12-18): late-age landmarks (factory … Rift Engine)   // H9 (2026-12-12): the frontier culture's prefab buildings

export const VERSION = 1;
const CORNER_LIP = 0.01, CORNER_INSET = 0.03;   // m: front / back runs reach past a corner, side runs stop short of it (no two faces in one plane: report #156)

/** xorshift (the generator town-draw.js always used), 0..1 */
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 10000) / 10000; }; }
/** a separate stream per decoration, so adding one never reshuffles the others */
export function rngFor(seed, key) { let h = 2166136261 ^ (seed >>> 0); for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } return rng(h >>> 0); }
const r3 = v => Math.round(v * 1000) / 1000;
/** A weighted pick from { id: weight } (keys starting with _ are notes). */
export function pickWeighted(map, r) {
  const e = Object.entries(map).filter(([k, w]) => !k.startsWith('_') && w > 0), tot = e.reduce((a, [, w]) => a + w, 0);
  let x = r() * tot;
  for (const [k, w] of e) { x -= w; if (x < 0) return k; }
  return e[e.length - 1]?.[0];
}

/**
 * The building's form: a one-storey type (styles.json `types`) under a landmark (`landmarks`): ridge, pitch, door piece,
 * open bay, bay rail, what stands in the bay… A plain house has an empty form.
 */
export function houseForm(h, S) {
  const typ = h.type ? S.types?.[h.type] : null, land = h.kind ? S.landmarks[h.kind] : null;
  return { ...(typ || {}), ...(land || {}) };
}

/** Everything rolled for one house (deterministic from the record + styles + quality). */
export function houseLook(h, S, { quality = 'medium', force = null } = {}) {
  const land = h.kind ? S.landmarks[h.kind] : null, typ = h.type ? S.types?.[h.type] : null;
  // a landmark's style and roof are defaults: the record's own win (a wooden watch tower, a thatched smithy)
  const styleId = h.style || land?.style || 'timber';
  const st = S.styles[styleId] || S.styles.timber;
  const Q = S.quality[quality] || S.quality.medium;
  // a culture (a village's palette: data/styles.json cultures) may pick the roof, recolour walls and shutters and make
  // decorations commoner or rarer; a house with no culture is exactly the style's own roll (Oathwild's towns)
  const cul = h.culture ? S.cultures?.[h.culture] : null;
  const wrap = (list, i) => list[((i ?? 0) % list.length + list.length) % list.length];
  const roofId = h.roofKind || land?.roof || (cul?.roofs?.[styleId] ? pickWeighted(cul.roofs[styleId], rngFor(h.seed, 'roof')) : wrap(st.roofs, h.roof));
  const pickC = (list, key) => list[Math.floor(rngFor(h.seed, key)() * list.length)];
  const plaster = wrap(cul?.plasters?.[styleId] || st.plasters, h.plaster);
  const tradeIds = Object.keys(S.trades).filter(k => !k.startsWith('_') && S.trades[k].random !== false);   // (random: false = only when a house names it)
  const trade = h.shop || land?.trade ? (h.trade || land?.trade || tradeIds[Math.floor(rngFor(h.seed, 'trade')() * tradeIds.length)]) : null;
  const deco = {};
  for (const [k, odds] of Object.entries(st.deco)) deco[k] = rngFor(h.seed, 'deco:' + k)() < Math.min(1, odds * (cul?.deco?.[k] ?? 1) * (typ?.deco?.[k] ?? 1)) * Q.deco;
  if (land?.balcony) deco.balcony = true;
  if (force) for (const [k, v] of Object.entries(force)) if (k in deco) deco[k] = !!v;      // the page's decoration switches
  return {
    style: styleId, family: st.family, roof: roofId, plaster, quality,
    shutter: pickC(cul?.shutters || st.shutters, 'shutter'), door: pickC(st.doorTints, 'door'), frame: st.frameTint,
    trade, kind: h.kind || null, type: typ ? h.type : null, culture: cul ? h.culture : null, deco,
    roofShape: pickRoofShape(h, S, land, typ, cul) || null,              // js/roofs.js (2026-11-30): flat, mansard, saltbox… null = classic
    stone: stoneDef(S, houseStone(h, S))?.id || null,
  };
}

/**
 * Describe one house. ctx (plain numbers, so a house + its ctx can be saved and opened on the page): streetY = ground
 * height at the door spot (steps), yard = { d, y } when the house has a back yard (rain barrel, woodpile go there;
 * nothing is put behind a house that has none), quality.
 */
export function describeHouse(h, S, ctx = {}) {
  // a frontier prefab building (style family 'prefab' or a frontier id: js/frontier.js) — no Kenney pieces, no stone
  if (isLate(h, S)) return describeLate(h, S, ctx);
  if (isPrefab(h, S)) return describePrefab(h, S, ctx, houseLook(h, S, { quality: ctx.quality || 'medium', force: ctx.force }));
  // a stone style (data/styles.json stones; h.stone / its culture's / its style's): quoins and lintels in the stone's
  // trim, then every cut-stone and rubble look repainted in the stone (js/stones.js); the sandstone = the plain house
  const def = stoneDef(S, houseStone(h, S));
  if (!def) return describePlainHouse(h, S, ctx);
  const d = describePlainHouse(h, stoneStyles(S, def), ctx);
  d.parts = restoneParts(d.parts, def);
  return d;
}
function describePlainHouse(h, S, ctx) {
  const C = S.cell, quality = ctx.quality || 'medium', Q = S.quality[quality] || S.quality.medium;
  const L = houseLook(h, S, { quality, force: ctx.force });
  const st = S.styles[L.style], fam = S.families[L.family], roofK = S.roofs[L.roof], land = h.kind ? S.landmarks[h.kind] : null;
  const form = houseForm(h, S);                               // type + landmark: ridge, pitch, door piece, open bay…
  // a style may build its upper storeys in another style (stone ground floor, half-timbered above)
  const stU = st.upper ? S.styles[st.upper] : st, famU = S.families[stU.family];
  const stTop = h.storeys > 1 ? stU : st;
  const [wc, dc] = h.cells, W = h.w ?? wc * C, D = h.d ?? dc * C, storeys = h.storeys;
  const parts = [], smoke = [];
  const add = (o, tag) => { o.tag = tag; parts.push(o); return o; };
  const wallCells = familyCells(S, L.style, L), upperCells = st.upper ? familyCells(S, st.upper, L) : wallCells;
  const rnd = rng(h.seed);
  const swap = id => (Q.swap && S.lowSwap[id]) || id;
  const pick = list => swap(list[Math.floor(rnd() * list.length)]);
  const plainOdds = Q.plainOdds;
  const jd = h.jetty && storeys > 1 ? S.jetty.depth : 0;
  const floorY = h.floorY, top = floorY + storeys * C;
  const DS = S.decoSizes;
  const openFront = Math.min(wc, form.openFront || 0);        // smithy, stable, workshop: this many front cells are an open bay
  const doorPiece = form.doorPiece === 'wide' ? (fam.wideDoor || 'wall-doorway-round') : form.doorPiece;
  const porch = !land && L.deco.porch && wc >= 2 && storeys >= 2 && !h.shop ? h.door.cell : -1;   // recessed porch at the door
  const pd = DS.porch.depth;
  // party walls (owner 2026-11-30: "potential clipping between houses, especially the corners of the roofs"): a terrace
  // house shares its side wall with the next one (h.party: the local x sides, -1 / 1). Nothing of it reaches past a party
  // wall — no gable overhang, bargeboard, corner post, beam end, plinth lip or side window there — and its roof is a
  // gable along the street, so two neighbours' roofs meet end to end at the wall (js/envelope.js checks it).
  const party = new Set((h.party || []).filter(v => v === -1 || v === 1));
  const out1 = (sx, v) => party.has(sx) ? 0 : v;                // how far a trim may stand out past side sx


  // -------------------------------------------------------------- walls, storey by storey (Kenney pieces)
  // side: outward normal n, the edge point of cell i, how many cells; the front is -z
  const frontZ = k => -D / 2 - (k >= 1 ? jd : 0);
  const sides = [
    { key: 'front', n: [0, -1], n_: wc, edge: (i, k) => [-W / 2 + C * (i + 0.5), frontZ(k)] },
    { key: 'back', n: [0, 1], n_: wc, edge: i => [-W / 2 + C * (i + 0.5), D / 2] },
    { key: 'left', n: [-1, 0], n_: dc, edge: i => [-W / 2, -D / 2 + C * (i + 0.5)] },
    { key: 'right', n: [1, 0], n_: dc, edge: i => [W / 2, -D / 2 + C * (i + 0.5)] },
  ];
  const out = S.wallOut, xface = out < 0 ? 0.4 : 0.5;
  const wallPiece = (id, e, n, y, tag, extra = {}) => {
    // piece axis (out * x) → n; outer face (piece x = xface) on the edge point
    const vx = out * n[0], vz = out * n[1], yaw = Math.atan2(-vz, vx);
    const ox = e[0] - xface * C * vx, oz = e[1] - xface * C * vz;
    const part = add({ s: 'kit', kit: 'town', id, p: [r3(ox), r3(y), r3(oz)], r: [0, r3(yaw), 0], sc: [C, C, C], cells: wallCells, ...extra }, tag);
    const sid = part.cells === upperCells && st.upper ? st.upper : L.style;
    if (S.families[S.styles[sid].family].pieceCells?.[id]) part.cells = familyCells(S, sid, L, id);
    const g = S.windowGlass[id];
    if (g) {                                                  // leaded glass in the opening, just inside the face
      const [hz, y0, y1, inset = 0.08] = g;
      add({ s: 'quad', m: 'glass', t: S.glassTint, w: r3(hz * 2 * C + 0.08), h: r3((y1 - y0) * C + 0.06), p: [r3(e[0] - n[0] * inset), r3(y + (y0 + y1) / 2 * C), r3(e[1] - n[1] * inset)], r: [0, r3(Math.atan2(n[0], n[1])), 0] }, 'window glass');
    }
    return g;
  };
  const windowsAt = [];                                       // [{ e, n, y, k, side, i }] front + side windows (window boxes)
  const blankSide = [];                                       // ground-floor side cells with no window (nets, oars hang there)
  for (let k = 0; k < storeys; k++) {
    const y = floorY + k * C, fk = k >= 1 ? famU : fam, cellsK = k >= 1 ? upperCells : wallCells;
    for (const sd of sides) for (let i = 0; i < sd.n_; i++) {
      const front = sd.key === 'front';
      let id;
      if (front && k === 0 && i < openFront) continue;       // open forge front
      if (front && k === 0 && i === h.door.cell) id = doorPiece || fam.door;
      // the balcony's door: on the first upper floor only, where the balcony is (Oathwild #251, 2026-12-03: "a door floats" —
      // a three-storey house had the same door on its top floor too, opening onto nothing, with no frame)
      else if (front && k === 1 && L.deco.balcony && i === balconyCell(h, wc)) id = fk.door;
      else if (!front && party.has(sd.key === 'left' ? -1 : sd.key === 'right' ? 1 : 0)) { rnd(); id = fk.plain; }
      else if (!front && rnd() < plainOdds) id = fk.plain;
      else if (!front) id = fk.small;
      else id = pick(k === 0 ? fam.ground : fk.upper);
      if (land && h.kind === 'tower' && id !== fam.door) id = k === 0 ? fam.plain : (i % 2 ? fam.plain : fk.small);
      let e = sd.edge(i, k);
      if (front && k === 0 && i === porch) e = [e[0], e[1] + pd];       // the porch: the door wall set back
      // corners (owner report #156, 2026-11-27: z-fighting up a plaster house's corner): every run was drawn full length,
      // so at each corner one run's END face lay in the SAME plane as the other run's outer face. Now the front / back
      // runs win the corner: their corner pieces reach CORNER_LIP past it (the end face stands clear of the side wall),
      // and the left / right runs stop CORNER_INSET short (their ends buried inside the front / back wall). Each piece is
      // stretched or shrunk along the run and moved so its inner joint stays flush. tests/describe.test.mjs measures it.
      let trim = null;
      if (i === 0 || i === sd.n_ - 1) {
        const fb = front || sd.key === 'back', per = fb ? CORNER_LIP : -CORNER_INSET;
        const ends = sd.n_ === 1 ? 2 : 1;
        trim = { sc: [C, C, r3(C + ends * per)] };
        if (ends === 1) {
          const dir = (i === 0 ? -1 : 1) * per / 2;           // toward the corner when growing, away when shrinking
          e = fb ? [e[0] + dir, e[1]] : [e[0], e[1] + dir];
        }
      }
      const g = wallPiece(id, e, sd.n, y, front ? 'front wall' : 'wall', { ...(trim || {}), ...(cellsK !== wallCells ? { cells: cellsK } : {}) });
      // (big double doors take the building's light frame colour: dark door paint over 2 m of shaded doorway read as a hole)
      if (doorPiece && id === doorPiece && form.doorFill) { const [hz, y0, y1] = form.doorFill; add({ s: 'box', m: 'door', t: st.frameTint, w: r3(hz * 2 * C + 0.1), h: r3((y1 - y0) * C), d: 0.08, p: [r3(e[0]), r3(y + (y0 + y1) / 2 * C), r3(e[1] + 0.12)] }, 'double door'); }
      if (g && (front || sd.key === 'left' || sd.key === 'right')) windowsAt.push({ e, n: sd.n, y, k, side: sd.key, i, half: g[0] * C, id, g });
      if (!front && !g && k === 0 && (sd.key === 'left' || sd.key === 'right') && !party.has(sd.key === 'left' ? -1 : 1)) blankSide.push({ e, n: sd.n, i, side: sd.key });
    }
    // a jettied storey stands out past the one below: close its sides over the overhang
    if (k >= 1 && jd) for (const sx of [-1, 1]) add({ s: 'box', m: stU.wall, t: L.plaster, w: 0.3, h: C, d: r3(jd - 0.03), p: [r3(sx * (W / 2 - 0.15)), r3(y + C / 2), r3(-D / 2 - jd / 2 + 0.015)] }, 'jetty side');   // 3 cm behind the upper front wall's face (#156)
  }
  // the jetty: a floor box under the overhang, a beam along its front and corbels under it
  if (jd) for (let k = 1; k < storeys; k++) {
    const y = floorY + k * C;
    add({ s: 'box', m: 'planks', t: '#f0dcc4', w: r3(W - 0.10), h: 0.16, d: r3(jd + 0.25), p: [0, r3(y - 0.08), r3(-D / 2 - jd / 2 + 0.145)] }, 'jetty floor');   // ends 5 cm inside (buried in a corner porch's post + side) the side walls, front 2 cm behind the upper wall's face (#156)
    { const a = -W / 2 - out1(-1, 0.05), b = W / 2 + out1(1, 0.05); add({ s: 'box', m: 'timber', t: stU.frameTint, w: r3(b - a), h: 0.3, d: 0.3, p: [r3((a + b) / 2), r3(y - 0.05), r3(-D / 2 - jd + 0.1)] }, 'jetty beam'); }
    if (S.jetty.corbels) for (let i = 0; i <= wc; i++) {
      const x = -W / 2 + C * i + (i === 0 ? 0.2 : i === wc ? -0.2 : 0);
      add({ s: 'box', m: 'timber', t: stU.frameTint, w: 0.22, h: 0.55, d: r3(jd + 0.1), p: [r3(x), r3(y - 0.45), r3(-D / 2 - jd / 2)], r: [0.5, 0, 0] }, 'corbel');
    }
  }
  // open front (smithy): posts and a beam where the wall would be
  if (openFront) {
    const x1 = -W / 2 + C * openFront;
    for (const x of [-W / 2 + 0.15, x1 - 0.15, (x1 - W / 2) / 2]) add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.3, h: C, d: 0.3, p: [r3(x), r3(floorY + C / 2), r3(-D / 2 + 0.15)] }, 'post');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: r3(C * openFront), h: 0.32, d: 0.34, p: [r3((x1 - W / 2) / 2), r3(floorY + C - 0.16), r3(-D / 2 + 0.15)] }, 'beam');
    add({ s: 'box', m: 'cobbles', t: '#b0a898', w: r3(C * openFront - 0.2), h: 0.1, d: r3(D - 0.3), p: [r3((x1 - W / 2) / 2), r3(floorY + 0.05), 0] }, 'floor');
    // the back + inner walls of the open bay are already the house's own walls; a plain wall closes it off inside
    // (not when the whole front is open: the right side wall is that wall)
    if (openFront < wc) add({ s: 'box', m: st.wall, t: L.plaster, w: 0.2, h: C, d: r3(D - 0.3), p: [r3(x1), r3(floorY + C / 2), 0] }, 'wall');
    // a bay rail: a waist-high counter (stone) or rail (wood) between the posts, so the bay is a stall you look into and
    // the house's one collider is honest (no invisible wall across an open front)
    if (form.bayRail) bayRail(form.bayRail, -W / 2 + 0.3, x1 - 0.3, -D / 2 + 0.15, floorY, st, add, S);
    const bay = { x0: -W / 2 + 0.25, x1: x1 - 0.25, z0: -D / 2 + 0.45, z1: D / 2 - 0.3, y: floorY + 0.1 };
    if (form.hay) bayHay(bay, add, h.seed);
    if (form.bench) bayBench(bay, add, S, h.seed);
    // stall partitions between the hay bales (a stable, a byre: one beast a stall), and a trade's own pieces in the bay
    // (styles.json landmarks bayKit: [kind, share across, share deep, yaw] — js/trades.js pieces: a meat rack, a potter's wheel…)
    if (form.stalls) { const bw = bay.x1 - bay.x0, n = Math.max(1, Math.floor(bw / 1.3)); for (let i = 1; i < n; i++) { const x = bay.x0 + bw * i / n; add({ s: 'box', m: 'planks', t: '#d8bc9c', w: 0.08, h: 1.3, d: 1.5, p: [r3(x), r3(bay.y + 0.65), r3(bay.z1 - 0.8)] }, 'stall partition'); add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.14, h: 1.5, d: 0.14, p: [r3(x), r3(bay.y + 0.75), r3(bay.z1 - 1.55)] }, 'stall post'); } }
    for (const [kind, fx, fz, yaw = 0] of form.bayKit || []) for (const q of describeProp({ kind, at: [r3(bay.x0 + (bay.x1 - bay.x0) * fx), r3(bay.z0 + (bay.z1 - bay.z0) * fz)], facing: yaw, y: bay.y }, S) || []) add(q, q.tag);
  }
  // the porch: two posts on the front line, a deck, side panels and a ceiling (all inside the house's footprint)
  if (porch >= 0) {
    const [ex] = sides[0].edge(porch, 0), z0 = -D / 2;
    for (const sx of [-1, 1]) {
      add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.24, h: C, d: 0.24, p: [r3(ex + sx * (C / 2 - 0.16)), r3(floorY + C / 2), r3(z0 + 0.09)] }, 'porch post');   // 3 cm proud of the deck's front (and off a corner beam's back face)
      // (CORNER_INSET in from the cell's edge: a porch in a corner cell sat flush in the side wall's face — report #156)
      add({ s: 'box', m: st.wall, t: L.plaster, w: 0.12, h: C, d: r3(pd - 0.04), p: [r3(ex + sx * (C / 2 - 0.06 - CORNER_INSET)), r3(floorY + C / 2), r3(z0 + pd / 2)] }, 'porch side');
    }
    // deck, ceiling and beam end INSIDE the side panels, each at its own depth: no two end faces share a plane
    const pw = r3(C - 2 * CORNER_INSET - 0.06), bw = r3(C - 2 * CORNER_INSET - 0.1);
    add({ s: 'box', m: 'planks', t: '#f0dcc4', w: pw, h: 0.12, d: pd, p: [r3(ex), r3(floorY + 0.06), r3(z0 + pd / 2)] }, 'porch deck');
    add({ s: 'box', m: 'planks', t: '#e8d4bc', w: pw, h: 0.1, d: pd, p: [r3(ex), r3(floorY + C - 0.08), r3(z0 + pd / 2)] }, 'porch ceiling');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: bw, h: 0.26, d: 0.26, p: [r3(ex), r3(floorY + C - 0.2), r3(z0 + 0.12)] }, 'porch beam');
  }

  // -------------------------------------------------------------- timber dressing: corner posts, floor beams
  if (L.deco.corners) for (let k = 0; k < storeys; k++) {
    const y = floorY + k * C, fz = frontZ(k), cs = DS.corner, sk = k >= 1 ? stU : st;
    for (const [x, z] of [[-W / 2, fz], [W / 2, fz], [-W / 2, D / 2], [W / 2, D / 2]]) if (!party.has(Math.sign(x)))
      add({ s: 'box', m: sk.quoin, t: sk.quoinTint, w: cs, h: C, d: cs, p: [r3(x - Math.sign(x) * (cs / 2 - 0.08)), r3(y + C / 2), r3(z - Math.sign(z) * (cs / 2 - 0.08))] }, 'corner beam');
  }
  if (L.deco.floorBeams) for (let k = 1; k < storeys; k++) {
    const y = floorY + k * C, fz = frontZ(k), b = DS.floorBeam;
    { const a = -W / 2 - out1(-1, 0.06), c = W / 2 + out1(1, 0.06); add({ s: 'box', m: 'timber', t: stU.frameTint, w: r3(c - a), h: b, d: 0.12, p: [r3((a + c) / 2), r3(y), r3(fz - 0.05)] }, 'floor beam'); }   // 1 cm proud of the wall's own trim (#156)
    for (const sx of [-1, 1]) if (!party.has(sx)) add({ s: 'box', m: 'timber', t: stU.frameTint, w: 0.12, h: b, d: r3(D + jd + 0.04), p: [r3(sx * (W / 2 + 0.04)), r3(y), r3(-jd / 2)] }, 'floor beam');   // 2 cm past the front and back walls (#156)
  }
  // a stone base course round the bottom of the walls (gaps at the door and an open front)
  if (st.baseCourse && !openFront) {
    const bh = st.baseCourse, o = DS.baseCourseOut, y = floorY + bh / 2;
    const dx0 = -W / 2 + C * h.door.cell, dx1 = dx0 + C;
    const doorGap = porch >= 0 ? [dx0, dx1] : [dx0 + C / 2 - 0.62, dx0 + C / 2 + 0.62];
    for (const [a, b] of [[-W / 2 - out1(-1, o), doorGap[0]], [doorGap[1], W / 2 + out1(1, o)]]) if (b - a > 0.05) add({ s: 'box', m: st.base, t: st.baseTint, w: r3(b - a), h: bh, d: 0.14, p: [r3((a + b) / 2), r3(y), r3(-D / 2 - o + 0.07 - 0.07)] }, 'base course');
    { const a = -W / 2 - out1(-1, o), b = W / 2 + out1(1, o); add({ s: 'box', m: st.base, t: st.baseTint, w: r3(b - a), h: bh, d: 0.14, p: [r3((a + b) / 2), r3(y), r3(D / 2 + o - 0.07)] }, 'base course'); }
    for (const sx of [-1, 1]) if (!party.has(sx)) add({ s: 'box', m: st.base, t: st.baseTint, w: 0.14, h: bh, d: r3(D + 2 * o), p: [r3(sx * (W / 2 + o - 0.07)), r3(y), 0] }, 'base course');
  }

  // -------------------------------------------------------------- the roof
  const roofRect = { x0: -W / 2, x1: W / 2, z0: -D / 2 - jd, z1: D / 2 };
  const ridgeKind = party.size && !land ? 'x' : form.ridge || h.ridge || (L.deco.hipRoof ? 'hip' : 'long');
  const pitch = form.pitch || h.pitch || (roofK.pitch[0] + (roofK.pitch[1] - roofK.pitch[0]) * ((h.seed % 7) / 6));
  // a roof SHAPE (js/roofs.js, styles.json roofShapes: shallow, flat with a patio, mansard, saltbox, cross gable, turret)
  const shapeId = roofShapeOf(h, S, L, party, land), roofFrom = parts.length;
  const roof = shapeId ? describeRoofShape(shapeId, { R: roofRect, top, roofK, st: stTop, L, add, S, h, party, pitch, gableRoof, hipRoof, W, D, C, floorY, storeys, Q })
    : ridgeKind === 'pyramid' ? pyramidRoof(roofRect, top, roofK, st, L, add, land)
    : ridgeKind === 'hip' ? hipRoof(roofRect, top, roofK, stTop, L, add, { pitch: pitch * (S.hip?.pitch ?? 1) })
    : gableRoof(roofRect, top, roofK, stTop, L, add, { front: ridgeKind === 'front' || (ridgeKind === 'long' && W < D), pitch, party: ridgeKind === 'x' ? [...party] : [] });
  // a gablet (a little gable standing on the front eave) or dormers on a big front slope — never both
  const gab = S.gablet;
  if (L.deco.gablet && roof.kind === 'gable' && roof.slopeFront && roof.len >= gab.minLen && roof.span >= 4.5) gablet(roof, sides[0].edge(h.door.cell, 0)[0], stTop, L, roofK, add, gab, S);
  else if (L.deco.dormer && roof.kind === 'gable' && roof.slopeFront && roof.span >= 5.5 && roof.len >= 6 && !roofK.noDormers) dormers(roof, h, stTop, L, roofK, add, DS, S);
  if (L.deco.vane && (roof.kind === 'gable' || roof.kind === 'hip') && !land) weatherVane(roof, h, roofK, add, S.vane);
  roofDressing(parts, roofFrom, roofK, h, quality, add);       // modelled barrel tiles, sod tufts (roofs with tubes / tufts)
  // the chimney through the roof by one gable end: stack, cap, pots
  if ((h.chimney && h.kind !== 'tower') || land?.forge) {
    const g = roof;
    const along = (h.seed % 2 ? 1 : -1) * (g.len / 2 - 1.1), across = g.span * 0.12;
    const [cx, cz] = g.alongX ? [along + g.cx, across + g.cz] : [across + g.cx, along + g.cz];
    const ch = g.rise + 1.4, base = top - 0.8;   // (a hip roof's chimney stands by a ridge end, where the roof is tallest)
    add({ s: 'box', m: 'stone', t: '#b8b0a4', w: 0.95, h: r3(ch + 0.8), d: 0.95, p: [r3(cx), r3(base + (ch + 0.8) / 2), r3(cz)] }, 'chimney');
    add({ s: 'box', m: 'stone', t: '#9a9288', w: 1.15, h: 0.18, d: 1.15, p: [r3(cx), r3(top + ch + 0.09), r3(cz)] }, 'chimney cap');
    let topY = top + ch + 0.18;
    if (L.deco.chimneyPots) {
      const two = h.seed % 3 === 0;
      for (const o of two ? [-0.22, 0.22] : [0]) add({ s: 'cyl', m: 'clay', t: '#c88a6a', rt: 0.13, rb: 0.17, h: 0.5, n: 8, p: [r3(cx + o), r3(topY + 0.25), r3(cz)] }, 'chimney pot');
      topY += 0.5;
    }
    smoke.push([r3(cx), r3(topY), r3(cz)]);
  }

  // -------------------------------------------------------------- plinth + steps (the house on a slope)
  if (floorY - h.baseY > 0.12) { const a = -W / 2 - out1(-1, 0.12), b = W / 2 + out1(1, 0.12); add({ s: 'box', m: 'stone', t: '#c0b8aa', w: r3(b - a), h: r3(floorY - h.baseY), d: r3(D + 0.24), p: [r3((a + b) / 2), r3(h.baseY + (floorY - h.baseY) / 2), 0] }, 'plinth'); }
  const [doorLX] = sides[0].edge(h.door.cell, 0);
  const streetY = ctx.streetY ?? floorY - 0.12;
  const climb = floorY - streetY;
  if (h.door.cell < openFront) { /* the door cell is part of the open bay (a hay store): no door step */ }
  else if (climb > 0.28) {
    const n = Math.min(6, Math.ceil(climb / 0.2));
    for (let i = 0; i < n; i++) add({ s: 'box', m: 'stone', t: '#a8a094', w: 1.5, h: r3(climb * (n - i) / n), d: 0.34, p: [r3(doorLX), r3(streetY + climb * (n - i) / n / 2 - 0.05), r3(-D / 2 - 0.17 - 0.34 * i)] }, 'step');
  } else add({ s: 'box', m: 'stone', t: '#b0a89c', w: 1.5, h: 0.16, d: 0.38, p: [r3(doorLX), r3(floorY - 0.06), r3(-D / 2 - 0.19)] }, 'door step');

  // -------------------------------------------------------------- the door: frame, canopy or shop awning, lantern
  const doorZ = -D / 2 + (porch >= 0 ? pd : 0);
  if (L.deco.doorFrame && !openFront) {
    const fm = L.style === 'timber' || L.style === 'wood' ? 'timber' : 'stone', ft = fm === 'timber' ? st.frameTint : '#c8c0b2';
    for (const sx of [-1, 1]) add({ s: 'box', m: fm, t: ft, w: 0.22, h: 2.3, d: 0.14, p: [r3(doorLX + sx * 0.70), r3(floorY + 1.15), r3(doorZ - 0.05)] }, 'door frame');   // inner face 1 cm inside the door piece's opening (its edge is 0.603 m out; #156)
    add({ s: 'box', m: fm, t: ft, w: 1.7, h: 0.26, d: 0.18, p: [r3(doorLX), r3(floorY + 2.36), r3(doorZ - 0.06)] }, 'door frame');
  }
  if (h.shop && !land) add({ s: 'kit', kit: 'town', id: 'overhang', p: [r3(doorLX), r3(floorY), r3(-D / 2 + C / 2)], r: [0, Math.PI / 2, 0], sc: [C, C, r3(C * 0.985)], cells: { '9,3': ['timber', st.frameTint], '11,3': ['planks', '#d8bc9c'], '*': ['timber', st.frameTint] } }, 'shop awning');   // ends clear of the wall joints (#156)
  else if (L.deco.canopy && porch < 0 && !openFront) canopy(doorLX, doorZ, floorY, roofK, st, add, DS.canopy);
  const lanterns = form.lanterns || (L.deco.doorLantern ? 1 : 0);
  for (let i = 0; i < lanterns; i++) {
    const sx = lanterns === 2 ? (i ? 1 : -1) : (h.seed % 2 ? 1 : -1);
    wallLantern(doorLX + sx * DS.lantern.side, floorY + DS.lantern.y, doorZ, add, DS.lantern);
  }
  // hanging shop sign beside the door, on a wrought-iron bracket that reaches well out over the street (round 4)
  // (a one-storey house's eaves come down low: with a front yard (h.front) its sign hangs from a post in front of it,
  // without one from a bracket under the eaves with a smaller board, still clear of heads)
  if (L.trade) shopSign(h, L, S, add, storeys > 1 ? { doorLX, W, wc, z: frontZ(1), y: floorY + DS.sign.yUpper }
    : signPost(h, S) ? { doorLX, W, wc, z: -D / 2, y: floorY + DS.sign.postH, post: streetY }
    : { doorLX, W, wc, z: -D / 2, y: floorY + DS.sign.y, fit: floorY + 2.02 });
  // a shop front (market streets and squares): open counters with the trade's goods and striped awnings
  if (h.shopFront && h.shop && !land) shopFrontParts(h, L, S, add, { W, D, C, wc, openFront, floorY, groundY: Math.min(streetY - 0.05, h.baseY ?? floorY - 0.3), signX: null });
  // a banner beside a shop door (the old shop look, kept)
  if (h.shop && !land && storeys > 1) {
    const bi = h.door.cell + (h.door.cell + 1 < wc ? 1 : -1);
    if (bi >= 0 && bi < wc && !L.trade) { const [bx] = sides[0].edge(bi, 0); add({ s: 'kit', kit: 'town', id: (h.seed % 2) ? 'banner-red' : 'banner-green', p: [r3(bx), r3(floorY + C * 0.55), r3(-D / 2 + C / 2)], r: [0, Math.PI / 2, 0], sc: [C, C, C], cells: S.kitCells.town }, 'banner'); }
  }

  // -------------------------------------------------------------- window boxes with flowers, balconies
  if (L.deco.windowBox) {
    const wb = DS.windowBox, fr = rngFor(h.seed, 'flowers');
    for (const w of windowsAt) {
      if (w.side !== 'front') continue;
      if (w.k === 0 && h.shop) continue;
      if (fr() < 0.35) continue;                              // not every window
      const sill = w.y + 0.31 * C - wb.drop, ww = Math.max(0.7, Math.min(wb.w, w.half * 2 + 0.5));
      const cx = w.e[0], cz = w.e[1] - wb.d / 2 - 0.04;
      add({ s: 'box', m: 'paint', t: L.shutter, w: r3(ww), h: wb.h, d: wb.d, p: [r3(cx), r3(sill - wb.h / 2), r3(cz)] }, 'window box');
      add({ s: 'box', m: 'flowers', t: '#ffffff', w: r3(ww - 0.06), h: 0.1, d: r3(wb.d - 0.06), p: [r3(cx), r3(sill + 0.04), r3(cz)] }, 'flowers');
      const nfl = Q.flowers;
      for (let i = 0; i < nfl; i++) add({ s: 'blob', m: 'flowers', t: ['#ffffff', '#ffd8e0', '#fff0c0'][i % 3], r: 0, rad: r3(0.13 + fr() * 0.05), p: [r3(cx - ww / 2 + ww * (i + 0.5) / nfl), r3(sill + 0.12), r3(cz)] }, 'flowers');
    }
  }
  if (L.deco.balcony && storeys >= 2) {
    const bc = balconyCell(h, wc), [bx] = sides[0].edge(bc, 1), b = DS.balcony, y = floorY + C, z = frontZ(1);
    add({ s: 'box', m: 'planks', t: '#f0dcc4', w: b.w, h: 0.14, d: b.d, p: [r3(bx), r3(y + 0.02), r3(z - b.d / 2)] }, 'balcony');
    for (const o of [-1, 1]) add({ s: 'box', m: 'timber', t: stU.frameTint, w: 0.18, h: 0.7, d: 0.18, p: [r3(bx + o * (b.w / 2 - 0.25)), r3(y - 0.3), r3(z - b.d / 2 + 0.05)], r: [0.75, 0, 0] }, 'balcony bracket');
    const posts = 6;
    for (let i = 0; i <= posts; i++) add({ s: 'box', m: 'timber', t: stU.frameTint, w: 0.08, h: b.rail, d: 0.08, p: [r3(bx - b.w / 2 + 0.05 + (b.w - 0.1) * i / posts), r3(y + 0.08 + b.rail / 2), r3(z - b.d + 0.05)] }, 'balcony rail');
    for (const sx of [-1, 1]) add({ s: 'box', m: 'timber', t: stU.frameTint, w: 0.05, h: b.rail, d: r3(b.d - 0.05), p: [r3(bx + sx * (b.w / 2 - 0.06)), r3(y + 0.08 + b.rail / 2), r3(z - b.d / 2)] }, 'balcony rail');   // (inside the end posts' faces, 2.5 cm off the wall and the floor's front: ivy hangs at 0.5 / 2 / 3.5 cm)
    add({ s: 'box', m: 'timber', t: stU.frameTint, w: b.w + 0.06, h: 0.1, d: 0.12, p: [r3(bx), r3(y + 0.1 + b.rail), r3(z - b.d + 0.05)] }, 'balcony rail');
  }

  // -------------------------------------------------------------- stone lintels over plain windows
  if (L.deco.lintels) {
    const ln = S.lintel;
    for (const w of windowsAt) {
      const sk = w.k >= 1 ? stU : st;
      if (!sk.lintel || !ln.pieces.includes(w.id)) continue;
      const yaw = r3(Math.atan2(w.n[0], w.n[1])), o = ln.d / 2 + ln.out;
      add({ s: 'box', m: sk.lintel[0], t: sk.lintel[1], w: r3(w.half * 2 + ln.over * 2), h: ln.h, d: ln.d, p: [r3(w.e[0] + w.n[0] * o), r3(w.y + w.g[2] * C + ln.h / 2 + ln.gap), r3(w.e[1] + w.n[1] * o)], r: [0, yaw, 0] }, 'lintel');
      if (ln.key) add({ s: 'box', m: sk.lintel[0], t: sk.lintel[1], w: 0.24, h: r3(ln.h + 0.1), d: r3(ln.d + 0.02), p: [r3(w.e[0] + w.n[0] * (o + 0.03)), r3(w.y + w.g[2] * C + ln.h / 2 + ln.gap + 0.03), r3(w.e[1] + w.n[1] * (o + 0.03))], r: [0, yaw, 0] }, 'lintel');   // back 2 cm off the lintel's back (no shared plane)
    }
  }
  // -------------------------------------------------------------- flower pots either side of a door at street level
  if (L.deco.doorPots && climb <= 0.28 && !h.shop && !openFront) {
    const dp = S.doorPots, py = streetY - 0.04;
    for (const sx of [-1, 1]) {
      const x = doorLX + sx * dp.side, z = doorZ - dp.out;
      add({ s: 'cyl', m: 'clay', t: dp.tint, rt: dp.r, rb: r3(dp.r * 0.75), h: dp.h, n: 8, p: [r3(x), r3(py + dp.h / 2), r3(z)] }, 'door pot');
      add({ s: 'blob', m: 'flowers', t: sx < 0 ? '#ffffff' : '#ffe0e8', rad: r3(dp.r * 1.05), p: [r3(x), r3(py + dp.h + dp.r * 0.45), r3(z)] }, 'door pot');
    }
  }
  // -------------------------------------------------------------- fishing nets and crossed oars on blank side walls
  if (blankSide.length && (L.deco.nets || L.deco.oars)) {
    const fr = rngFor(h.seed, 'nets'), spots = [...blankSide].sort(() => fr() - 0.5);
    if (L.deco.nets && spots.length) wallNet(spots.shift(), floorY, add, S.nets, C);
    if (L.deco.oars && spots.length) wallOars(spots.shift(), floorY, add, C);
  }

  // -------------------------------------------------------------- ivy climbing the stone, yard things against the back
  if (L.deco.ivy) {
    const ir = rngFor(h.seed, 'ivy'), n = 2 + Math.floor(ir() * 3);
    for (let i = 0; i < n; i++) {
      const front = ir() < 0.5, hgt = Math.min(top - floorY - 0.4, 1.6 + ir() * (storeys * C * 0.7));
      // on a cell seam (between windows), climbing from the ground
      const seam = Math.floor(ir() * (wc + 1)), x = -W / 2 + C * seam;
      if (front && openFront && seam <= openFront) continue;           // (no ivy hanging in the air across an open bay)
      const z = front ? -D / 2 - 0.04 : D / 2 + 0.04;
      const lean = (ir() - 0.5) * 0.4;
      for (let j = 0; j < 3; j++) {
        const pw = 0.5 + ir() * 0.5 - j * 0.1, ph = hgt * (1 - j * 0.28), px = x + lean * j + (ir() - 0.5) * 0.3;
        const iw = Math.max(0.3, pw);   // (kept inside the wall's ends: ivy never reaches round a corner or past a party wall)
        add({ s: 'box', m: 'ivy', t: ['#ffffff', '#e0f0d0', '#c8e0b8'][j], w: r3(iw), h: r3(ph), d: 0.07, p: [r3(Math.max(-W / 2 + iw / 2 + 0.02, Math.min(W / 2 - iw / 2 - 0.02, px))), r3(floorY + ph / 2 - 0.05), r3(z + (front ? -1 : 1) * j * 0.015)] }, 'ivy');
      }
      add({ s: 'blob', m: 'ivy', t: '#ffffff', rad: 0.3, p: [r3(Math.max(-W / 2 + 0.33, Math.min(W / 2 - 0.33, x))), r3(floorY + hgt - 0.05), r3(z)] }, 'ivy');
    }
  }
  if (ctx.yard && ctx.yard.d >= 2.5) {
    const yz = D / 2, yy = Math.min(floorY, ctx.yard.y ?? floorY);
    if (L.deco.rainBarrel) {
      const sx = (h.seed % 2 ? -1 : 1) * (W / 2 - 0.55);
      add({ s: 'kit', kit: 'survival', id: 'barrel', p: [r3(sx), r3(yy - 0.05), r3(yz + 0.5)], r: [0, 0, 0], sc: [2.6, 2.6, 2.6], cells: S.kitCells.survival }, 'rain barrel');
      add({ s: 'box', m: 'iron', t: '#a0a4a8', w: 0.12, h: r3(top - yy - 1.0), d: 0.12, p: [r3(sx), r3(yy + 0.9 + (top - yy - 1.0) / 2), r3(yz + 0.12)] }, 'down pipe');
      { const gw = Math.min(W - 0.1, 6), gx = Math.max(-W / 2 + 0.05 + gw / 2, Math.min(W / 2 - 0.05 - gw / 2, sx * 0.5)); add({ s: 'box', m: 'iron', t: '#a0a4a8', w: r3(gw), h: 0.14, d: 0.18, p: [r3(gx), r3(top - 0.1), r3(yz + 0.12)] }, 'gutter'); }
    }
    if (L.deco.woodpile) woodpile((h.seed % 2 ? 1 : -1) * (W / 2 - 1.3), yy, yz, add, h.seed);
  }

  // -------------------------------------------------------------- landmarks: battlements, forge, bell cote, rose window
  if (land?.battlement) {
    const y = top, m = 0.55;
    for (const [x0, z0, x1, z1] of [[-W / 2, -D / 2, W / 2, -D / 2], [-W / 2, D / 2, W / 2, D / 2], [-W / 2, -D / 2, -W / 2, D / 2], [W / 2, -D / 2, W / 2, D / 2]]) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.1);
      for (let i = 0; i < n; i += 2) { const t = (i + 0.5) / n; add({ s: 'box', m: 'stone', t: '#c0b8ac', w: x0 === x1 ? 0.5 : r3(len / n), h: m, d: x0 === x1 ? r3(len / n) : 0.5, p: [r3(x0 + (x1 - x0) * t), r3(y + m / 2), r3(z0 + (z1 - z0) * t)] }, 'battlement'); }
    }
    add({ s: 'box', m: 'stone', t: '#a8a096', w: r3(W + 0.3), h: 0.25, d: r3(D + 0.3), p: [0, r3(top - 0.12), 0] }, 'battlement ledge');
  }
  if (land?.forge) {
    const fx = -W / 2 + 1.2, fz = D / 2 - 1.1;
    add({ s: 'box', m: 'stone', t: '#a89888', w: 1.8, h: 0.95, d: 1.5, p: [r3(fx), r3(floorY + 0.47), r3(fz)] }, 'forge');
    add({ s: 'box', m: 'iron', t: '#ff9a50', w: 1.2, h: 0.06, d: 0.9, p: [r3(fx), r3(floorY + 0.97), r3(fz)] }, 'forge coals');
    add({ s: 'box', m: 'stone', t: '#988878', w: 1.2, h: 1.6, d: 0.9, p: [r3(fx), r3(floorY + 1.9), r3(fz + 0.2)] }, 'forge hood');
    add({ s: 'box', m: 'iron', t: '#ffffff', w: 0.75, h: 0.3, d: 0.35, p: [r3(fx + 1.9), r3(floorY + 0.75), r3(fz - 0.7)] }, 'anvil');
    add({ s: 'box', m: 'timber', t: '#d0b496', w: 0.45, h: 0.6, d: 0.45, p: [r3(fx + 1.9), r3(floorY + 0.3), r3(fz - 0.7)] }, 'anvil block');
    add({ s: 'box', m: 'planks', t: '#dcc4a8', w: 1.4, h: 0.6, d: 0.6, p: [r3(fx + 3.4), r3(floorY + 0.3), r3(-D / 2 + 1.0)] }, 'water trough');
    add({ s: 'box', m: 'water', t: '#7aa0c0', w: 1.25, h: 0.05, d: 0.45, p: [r3(fx + 3.4), r3(floorY + 0.58), r3(-D / 2 + 1.0)] }, 'water');
  }
  if (land?.bellCote && roof.kind === 'gable') {
    const [bx, bz] = roof.alongX ? [roof.cx - roof.len / 2 + 0.7, roof.cz] : [roof.cx, roof.cz - roof.len / 2 + 0.7];
    const y = top + roof.rise;
    for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) add({ s: 'box', m: 'stone', t: '#c8c0b4', w: 0.18, h: 1.1, d: 0.18, p: [r3(bx + ox), r3(y + 0.4), r3(bz + oz)] }, 'bell cote');
    add({ s: 'cyl', m: 'iron', t: '#d8b060', rt: 0.12, rb: 0.32, h: 0.5, n: 8, p: [r3(bx), r3(y + 0.65), r3(bz)] }, 'bell');
    add({ s: 'cone', m: roofK.look, t: '#ffffff', rb: 0.85, h: 0.9, n: 4, p: [r3(bx), r3(y + 1.4), r3(bz)], r: [0, Math.PI / 4, 0] }, 'bell cote roof');
  }
  if (land?.wheel) waterWheel(land.wheel, h.wheelSide || land.wheel.side, W, D, floorY, h.baseY ?? floorY - 0.37, st, add);
  if (land?.roseWindow) {
    add({ s: 'cyl', m: 'stone', t: '#c8c0b2', rt: 0.75, rb: 0.75, h: 0.12, n: 12, p: [0, r3(top + 1.1), r3(-D / 2 - 0.06)], r: [Math.PI / 2, 0, 0] }, 'rose window');
    add({ s: 'cyl', m: 'glass', t: '#d8c8ff', rt: 0.6, rb: 0.6, h: 0.14, n: 12, p: [0, r3(top + 1.1), r3(-D / 2 - 0.07)], r: [Math.PI / 2, 0, 0] }, 'rose window');
  }
  return { parts, look: L, smoke, w: W, d: D };
}

/** A waist-high rail across an open bay (styles.json bayRails): 'stone' = a counter wall with a plank top, 'wood' = rails on short posts. */
function bayRail(kind, x0, x1, z, floorY, st, add, S) {
  const R = S.bayRails?.[kind], w = r3(x1 - x0), cx = r3((x0 + x1) / 2);
  if (!R || w <= 0.2) return;
  if (kind === 'stone') {
    add({ s: 'box', m: 'stone', t: '#c4bcb0', w, h: R.h, d: R.d, p: [cx, r3(floorY + R.h / 2), r3(z + 0.05)] }, 'bay counter');
    add({ s: 'box', m: 'planks', t: '#c8a888', w: r3(w + 0.06), h: R.cap, d: r3(R.d + 0.12), p: [cx, r3(floorY + R.h + R.cap / 2), r3(z + 0.05)] }, 'bay counter top');
    return;
  }
  const n = Math.max(1, Math.round(w / R.every));
  for (let i = 1; i < n; i++) add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.16, h: R.h, d: 0.16, p: [r3(x0 + w * i / n), r3(floorY + R.h / 2), r3(z)] }, 'bay rail post');
  for (const y of R.rails) add({ s: 'box', m: 'timber', t: st.frameTint, w, h: 0.1, d: 0.1, p: [cx, r3(floorY + y), r3(z - 0.02)] }, 'bay rail');
}
/**
 * A water wheel on a side wall (a mill): axle out of the wall, two rims of short planks, paddles between them, and a
 * stone race (channel) with water under it. Its footprint outside the wall is in houseBoxes (layout.js).
 */
export function wheelBox(wh, side, W, D) {
  if (side !== 'left' && side !== 'right') return null;
  const sx = side === 'right' ? 1 : -1, gap = 0.25;
  return { x0: sx > 0 ? W / 2 : -W / 2 - gap - wh.race, x1: sx > 0 ? W / 2 + gap + wh.race : -W / 2, z0: -wh.r - 0.4, z1: wh.r + 0.4 };
}
function waterWheel(wh, side, W, D, floorY, baseY, st, add) {
  if (side !== 'left' && side !== 'right') return;
  // the wheel dips into its race at the foot of the wall (on a river bank: at the bottom of the plinth)
  const sx = side === 'right' ? 1 : -1, cx = sx * (W / 2 + 0.25 + wh.race / 2), cy = baseY + wh.r - 0.15, R = wh.r;
  const rimN = 16, seg = 2 * Math.PI * R / rimN + 0.05;
  for (const ox of [-wh.w / 2, wh.w / 2]) for (let i = 0; i < rimN; i++) {
    const a = (i + 0.5) / rimN * Math.PI * 2;
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.12, h: 0.18, d: r3(seg), p: [r3(cx + ox), r3(cy + Math.sin(a) * R), r3(Math.cos(a) * R)], r: [r3(-a - Math.PI / 2), 0, 0] }, 'wheel rim');   // (its length along the rim: tangent)
  }
  for (let i = 0; i < wh.paddles; i++) {
    const a = i / wh.paddles * Math.PI * 2, rr = R - 0.35;
    add({ s: 'box', m: 'planks', t: '#d8bc9c', w: r3(wh.w - 0.1), h: 0.62, d: 0.06, p: [r3(cx), r3(cy + Math.sin(a) * rr), r3(Math.cos(a) * rr)], r: [r3(Math.PI / 2 - a), 0, 0] }, 'wheel paddle');   // (the board stands out from the rim)
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.1, h: 0.1, d: r3(R - 0.2), p: [r3(cx), r3(cy + Math.sin(a) * (R - 0.2) / 2), r3(Math.cos(a) * (R - 0.2) / 2)], r: [r3(-a), 0, 0] }, 'wheel spoke');
  }
  add({ s: 'cyl', m: 'iron', t: '#9a9ea2', rt: 0.16, rb: 0.16, h: r3(wh.race + 0.5), n: 8, p: [r3(sx * (W / 2 + (wh.race + 0.5) / 2)), r3(cy), 0], r: [0, 0, Math.PI / 2] }, 'wheel axle');
  // the race: two low stone walls and the water between them, under the wheel
  const L = 2 * R + 0.8, rx = cx, wy = baseY - 0.1;
  for (const o of [-1, 1]) add({ s: 'box', m: 'stone', t: '#b8b0a4', w: 0.3, h: 0.7, d: r3(L), p: [r3(rx + o * (wh.race / 2 + 0.15)), r3(wy), 0] }, 'mill race');
  add({ s: 'box', m: 'water', t: '#7aa0c0', w: r3(wh.race), h: 0.06, d: r3(L - 0.02), p: [r3(rx), r3(wy + 0.12), 0] }, 'mill race water');
}

/** Hay in a bay: stacked bales against the back wall and a manger along it. */
function bayHay(b, add, seed) {
  const W = b.x1 - b.x0, n = Math.max(1, Math.floor(W / 1.3)), bw = 1.1, bh = 0.5, bd = 0.6;
  for (let i = 0; i < n; i++) {
    const x = b.x0 + (i + 0.5) * W / n, tall = 2 + ((seed >> i) & 1);
    for (let k = 0; k < tall; k++) add({ s: 'box', m: 'thatch', t: k % 2 ? '#f0dca0' : '#e8d090', w: bw, h: bh, d: bd, p: [r3(x + (k % 2 ? 0.08 : -0.05)), r3(b.y + bh / 2 + k * bh), r3(b.z1 - bd / 2 - 0.05 - (k % 2) * 0.04)] }, 'hay bale');
  }
  add({ s: 'box', m: 'planks', t: '#c8a888', w: r3(Math.min(W - 0.2, 2.4)), h: 0.5, d: 0.5, p: [r3(b.x0 + W / 2), r3(b.y + 0.25), r3(b.z1 - bd - 0.4)] }, 'manger');
  add({ s: 'box', m: 'thatch', t: '#e8d090', w: r3(Math.min(W - 0.4, 2.2)), h: 0.12, d: 0.4, p: [r3(b.x0 + W / 2), r3(b.y + 0.52), r3(b.z1 - bd - 0.4)] }, 'manger hay');
}
/** A workbench, a crate and a barrel in a bay (a workshop, a farm shed). */
function bayBench(b, add, S, seed) {
  const W = b.x1 - b.x0, kit = (k, x, z, yaw = 0) => { const pp = S.props[k]; add({ s: 'kit', kit: pp[0], id: pp[1], p: [r3(x), r3(b.y), r3(z)], r: [0, r3(yaw), 0], sc: [pp[2], pp[2], pp[2]], cells: S.kitCells[pp[0]] }, k); };
  kit('workbench', b.x0 + W / 2, b.z1 - 0.6, Math.PI);
  kit(seed % 2 ? 'barrel' : 'crate', b.x0 + 0.5, b.z1 - 0.55);
  if (W > 2.2) kit('crate', b.x1 - 0.5, b.z1 - 0.55, 0.3);
}

/** A style's wall pieces: palette square → [look, tint] for this house's colours (L = houseLook, or the style's first picks). */
export function familyCells(S, styleId, L = null, pieceId = null) {
  const st = S.styles[styleId], fam = S.families[st.family];
  const plaster = L?.plaster ?? st.plasters[0], door = L?.door ?? st.doorTints[0], shut = L ? L.deco.shutters : true, shutter = L?.shutter ?? st.shutters[0];
  const roles = {
    wall: [st.wall, st.groundTint || plaster], frame: [st.frame, st.frameTint], door: ['door', door], quoin: [st.quoin, st.quoinTint],
    shutter: [shut ? 'paint' : st.frame, shut ? shutter : st.frameTint],
  };
  // a piece may paint a square differently (Kenney's plain wood wall uses the DOOR square for its panel: report it as wall)
  const cells = pieceId && fam.pieceCells?.[pieceId] ? { ...fam.cells, ...fam.pieceCells[pieceId] } : fam.cells;
  return Object.fromEntries(Object.entries(cells).map(([k, role]) => [k, roles[role] || roles.wall]));
}

function balconyCell(h, wc) { return h.door.cell + 1 < wc ? h.door.cell + 1 : Math.max(0, h.door.cell - 1); }

/** Gable roof over a rectangle: two slabs, gable triangles (with beams on timber), ridge cap, finials. */
function gableRoof(R, top, roofK, st, L, add, { front, pitch, ends = [-1, 1], braces = true, party = [] }) {
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const alongX = !front, len = alongX ? W : D, span = alongX ? D : W;
  const e = roofK.eave, gOver = roofK.gableOver, th = roofK.thick;
  const rise = (span / 2) * pitch, ang = Math.atan2(rise, span / 2), slope = (span / 2 + e) / Math.cos(ang);
  const turn = alongX ? 0 : Math.PI / 2;
  // (a party end stops at the wall: no overhang, bargeboard, finial or brace there — the neighbour's roof meets it)
  const isParty = end => party.includes(end);
  ends = ends.filter(end => !isParty(end));
  const ext = (end, side) => isParty(end) ? (side > 0 ? -0.005 : -0.015) : gOver + (side > 0 ? 0.01 : 0);

  for (const side of [-1, 1]) {
    // a slab: tilted about the ridge, its underside through the wall top at the eave line; in the house frame
    const mid = slope / 2, dy = Math.sin(ang) * mid, dh = Math.cos(ang) * mid;
    // slab centre: from the ridge (y top+rise, across 0) down the slope by `mid`, lifted by th/2 along its normal
    const nY = Math.cos(ang), nA = Math.sin(ang) * side;
    const across = side * dh + nA * th / 2, y = top + rise - dy + nY * th / 2;
    const eL = ext(-1, side), eR = ext(1, side), off = (eR - eL) / 2;
    const [px, pz] = alongX ? [cx + off, cz + across] : [cx + across, cz + off];
    // the two slabs' ends stop 1 cm apart (their end faces would share a plane by the ridge)
    add({ s: 'box', m: roofK.look, t: roofK.tint, under: roofK.under, edge: roofK.edge, w: r3(len + eL + eR), h: th, d: r3(slope), p: [r3(px), r3(y), r3(pz)], r: [r3(side * ang), turn, 0] }, 'roof');
  }
  // ridge cap
  const ry = top + rise + th * 0.6;
  { const rL = isParty(-1) ? -0.04 : gOver + 0.05, rR = isParty(1) ? -0.04 : gOver + 0.05, roff = (rR - rL) / 2, rlen = len + rL + rR;
  const rcx = alongX ? cx + roff : cx, rcz = alongX ? cz : cz + roff;
  if (roofK.ridge === 'roll' || roofK.ridge === 'thick') {
    const rr = roofK.ridge === 'thick' ? 0.34 : 0.17;
    add({ s: 'cyl', m: roofK.ridgeLook, t: roofK.ridgeTint, rt: rr, rb: rr, h: r3(rlen), n: roofK.ridge === 'thick' ? 8 : 6, p: [r3(rcx), r3(ry), r3(rcz)], r: alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0] }, 'ridge');
  } else add({ s: 'box', m: roofK.ridgeLook, t: roofK.ridgeTint, w: alongX ? r3(rlen) : 0.36, h: 0.24, d: alongX ? 0.36 : r3(rlen), p: [r3(rcx), r3(ry - 0.04), r3(rcz)] }, 'ridge'); }
  // gable ends
  for (const end of [-1, 1]) {
    const g = end * (len / 2 - 0.06);
    const P = (a, y, b) => alongX ? [r3(cx + a), r3(y), r3(cz + b)] : [r3(cx + b), r3(y), r3(cz + a)];
    add({ s: 'tri', m: st.gable, t: st.gable === st.wall ? L.plaster : '#ffffff', pts: [P(g, top, -span / 2), P(g, top, span / 2), P(g, top + rise, 0)] }, 'gable');
    // timber gables: a tie beam, a king post and two struts
    if (st.gableBeams && L.deco.gableBraces && braces && !isParty(end)) {
      const gg = end * (len / 2 + 0.02), b = 0.2, ft = st.frameTint;
      const beamAt = (a, b2, tag) => {
        const [x0, y0, z0] = a, [x1, y1, z1] = b2, l = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
        const pitchA = Math.atan2(y1 - y0, alongX ? (z1 - z0) : (x1 - x0));
        add({ s: 'box', m: 'timber', t: ft, w: alongX ? 0.12 : r3(l), h: b, d: alongX ? r3(l) : 0.12, p: [r3((x0 + x1) / 2), r3((y0 + y1) / 2), r3((z0 + z1) / 2)], r: alongX ? [r3(-pitchA), 0, 0] : [0, 0, r3(pitchA)] }, tag);
      };
      beamAt(P(gg, top + 0.1, -span / 2), P(gg, top + 0.1, span / 2), 'gable beam');
      add({ s: 'box', m: 'timber', t: ft, w: alongX ? 0.12 : 0.2, h: r3(rise - 0.3), d: alongX ? 0.2 : 0.12, p: P(gg, top + (rise - 0.3) / 2 + 0.1, 0) }, 'gable beam');
      beamAt(P(gg, top + 0.15, -span * 0.3), P(gg, top + rise * 0.62, -0.05), 'gable brace');
      beamAt(P(gg, top + 0.15, span * 0.3), P(gg, top + rise * 0.62, 0.05), 'gable brace');
    }
    // bargeboards: chunky painted boards along the sloped gable edges, just outside the slab ends (chunky painted borders)
    if (roofK.barge && L.deco.bargeboards && ends.includes(end)) {
      const bb = roofK.barge, nY = Math.cos(ang);
      for (const side of [-1, 1]) {
        const a = end * (len / 2 + gOver + bb.w / 2 + 0.03 + (side > 0 ? bb.w * 0.6 : 0));   // the two boards cross at the apex one in front of the other
        const mid = slope / 2, nA = Math.sin(ang) * side, c = th + bb.lift - bb.h / 2;   // its top edge bb.lift above the slab's top
        const acr = side * Math.cos(ang) * mid + nA * c, y = top + rise - Math.sin(ang) * mid + nY * c;
        const [px, pz] = alongX ? [cx + a, cz + acr] : [cx + acr, cz + a];
        add({ s: 'box', m: bb.look, t: bb.tint || st.frameTint, w: bb.w, h: bb.h, d: r3(slope + 0.06), p: [r3(px), r3(y), r3(pz)], r: [r3(side * ang), alongX ? 0 : Math.PI / 2, 0] }, 'bargeboard');
      }
    }
    if (roofK.finial && L.deco.finials && ends.includes(end)) {
      const fp = P(end * (len / 2 + gOver * 0.9), top + rise + th + 0.12, 0);
      add({ s: 'cyl', m: 'iron', t: '#ffffff', rt: 0.03, rb: 0.05, h: 0.6, n: 6, p: [fp[0], r3(fp[1] + 0.3), fp[2]] }, 'finial');
      add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.09, p: [fp[0], r3(fp[1] + 0.62), fp[2]] }, 'finial');
    }
  }
  // fascia boards under the eaves (the slab edge reads as a painted trim)
  return { kind: 'gable', alongX, len, span, rise, cx, cz, top, ang, e, th, slopeFront: alongX, gOver };
}

/** A rod (cylinder) from a to b. */
function rod(a, b, r, m, t, add, tag, n = 6) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
  add({ s: 'cyl', m, t, rt: r, rb: r, h: r3(l), n, p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(Math.atan2(Math.hypot(dx, dz), dy)), r3(Math.atan2(dx, dz)), 0] }, tag);
}
/** A beam (box, its length along a → b; w across, h up). */
export function beam(a, b, w, h, m, t, tag) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz);
  return { s: 'box', m, t, w, h, d: r3(l), p: [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2), r3((a[2] + b[2]) / 2)], r: [r3(-Math.atan2(dy, Math.hypot(dx, dz))), r3(Math.atan2(dx, dz)), 0], tag };
}

/** Hipped roof: four slabs that all slope down to the eaves (trapezoids along the long sides, triangles at the ends),
 *  the hips capped by ridge rolls. The ridge runs along the longer side; a square house gets a pyramid of four. */
function hipRoof(R, top, roofK, st, L, add, { pitch }) {
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const alongX = W >= D, len = alongX ? W : D, span = alongX ? D : W;
  const e = roofK.eave, th = roofK.thick;
  const rise = (span / 2) * pitch, ang = Math.atan2(rise, span / 2), slope = (span / 2 + e) / Math.cos(ang), S2 = slope / 2;
  const rl = len - span, mid = slope / 2, dy = Math.sin(ang) * mid, dh = Math.cos(ang) * mid, nY = Math.cos(ang);
  const P = (a, y, b) => (alongX ? [r3(cx + a), r3(y), r3(cz + b)] : [r3(cx + b), r3(y), r3(cz + a)]);
  const y = top + rise - dy + nY * th / 2, look = { m: roofK.look, t: roofK.tint, under: roofK.under, edge: roofK.edge, h: th };
  for (const side of [-1, 1]) {
    const nA = Math.sin(ang) * side;
    // the long slopes (trapezoids; a triangle when the house is square)
    const pts = rl > 0.05 ? [[-rl / 2, -side * S2], [rl / 2, -side * S2], [len / 2 + e, side * S2], [-(len / 2 + e), side * S2]] : [[0, -side * S2], [len / 2 + e, side * S2], [-(len / 2 + e), side * S2]];
    add({ s: 'prism', ...look, pts: pts.map(([a, b]) => [r3(a), r3(b)]), p: P(0, y, side * dh + nA * th / 2), r: [r3(side * ang), alongX ? 0 : Math.PI / 2, 0] }, 'roof');
    // the ends (triangles down to the gable walls)
    const tp = [[0, -side * S2], [span / 2 + e, side * S2], [-(span / 2 + e), side * S2]];
    add({ s: 'prism', ...look, pts: tp.map(([a, b]) => [r3(a), r3(b)]), p: P(side * (Math.max(0, rl) / 2 + dh) + nA * th / 2, y, 0), r: [r3(side * ang), alongX ? Math.PI / 2 : 0, 0] }, 'roof');
  }
  // ridge + four hip rolls (cover the seams where the slabs meet)
  const ry = top + rise + th * 0.6, rr = roofK.ridge === 'thick' ? 0.3 : 0.15;
  const ridgeA = P(-Math.max(0, rl) / 2, ry, 0), ridgeB = P(Math.max(0, rl) / 2, ry, 0);
  if (rl > 0.05) {
    if (roofK.ridge === 'board') add(beam(ridgeA, ridgeB, 0.36, 0.24, roofK.ridgeLook, roofK.ridgeTint, 'ridge'), 'ridge');
    else rod(ridgeA, ridgeB, rr, roofK.ridgeLook, roofK.ridgeTint, add, 'ridge', roofK.ridge === 'thick' ? 8 : 6);
  }
  if (rl <= 0.05) add({ s: 'blob', m: roofK.ridgeLook, t: roofK.ridgeTint, rad: r3(rr * 1.5), p: ridgeA }, 'ridge');
  for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
    // along the hip line, its axis rides a third of its radius above the slabs' top (a facet never lies in a slab's plane)
    const lift = th / Math.cos(ang) + rr * 0.3, f0 = (sa < 0 ? ridgeA : ridgeB).map((v, i) => (i === 1 ? r3(top + rise + lift) : v));
    const to = P(sa * (len / 2 + e * 0.92), top - e * 0.92 * Math.tan(ang) + lift, sb * (span / 2 + e * 0.92));
    const dl = Math.hypot(to[0] - f0[0], to[1] - f0[1], to[2] - f0[2]), from = f0.map((v, k) => r3(v + (to[k] - v) * (roofK.ridge === 'board' ? 0.22 : 0.06) / dl));   // (opposite hips of a pyramid are one line: keep them apart)
    const k = (sa + 1) + (sb + 1) / 2;                          // 0..3: each hip a hair thicker than the last (mirror-image hips never share a face's plane)
    if (roofK.ridge === 'board') add(beam(from, to, r3(0.28 + 0.012 * k), r3(0.19 + 0.008 * k), roofK.ridgeLook, roofK.ridgeTint, 'hip'), 'hip');
    else rod(from, to, r3(rr * (0.8 + 0.05 * k)), roofK.ridgeLook, roofK.ridgeTint, add, 'hip', 6 + (k % 2));
  }
  if (roofK.finial && L.deco.finials) for (const pt of rl > 0.05 ? [ridgeA, ridgeB] : [ridgeA]) {
    add({ s: 'cyl', m: 'iron', t: '#ffffff', rt: 0.03, rb: 0.05, h: 0.6, n: 6, p: [pt[0], r3(pt[1] + 0.3), pt[2]] }, 'finial');
    add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.09, p: [pt[0], r3(pt[1] + 0.62), pt[2]] }, 'finial');
  }
  return { kind: 'hip', alongX, len, span, rise, cx, cz, top, ang, e, th, slopeFront: alongX, rl: Math.max(0, rl), gOver: 0 };
}

/** A gablet: a little gable standing on the front eave over the door, its own small roof running back into the main
 *  slope, an attic window in its face. */
function gablet(g, doorX, st, L, roofK, add, gab, S) {
  const tanA = g.rise / (g.span / 2), cosA = Math.cos(g.ang), gw = gab.w;
  const lim = g.len / 2 - gw / 2 - g.e - 0.3;
  const x = Math.max(g.cx - lim, Math.min(g.cx + lim, doorX));
  const s0 = g.span / 2 + g.e * gab.at, zf = g.cz - s0;
  const yTop = s => g.top + g.rise - s * tanA + g.th / cosA;
  const y0 = yTop(s0) - 0.04;
  const gr = Math.min((gw / 2) * gab.pitch, g.top + g.rise + g.th - y0 - 0.35);
  if (gr < 0.8) return;
  const s1 = Math.max(0.2, (g.top + g.rise + g.th / cosA - (y0 + gr + roofK.thick * 1.6)) / tanA);
  const R = { x0: x - gw / 2, x1: x + gw / 2, z0: zf, z1: g.cz - s1 };
  gableRoof(R, y0, roofK, st, L, add, { front: true, pitch: gr / (gw / 2), ends: [-1], braces: false });
  // the attic window in its face
  const wy = y0 + gr * 0.36, wz = zf + 0.06;
  add({ s: 'quad', m: 'glass', t: S.glassTint, w: gab.win[0], h: gab.win[1], p: [r3(x), r3(wy), r3(wz - 0.02)], r: [0, Math.PI, 0] }, 'gablet window');
  for (const sx of [-1, 1]) add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.1, h: r3(gab.win[1] + 0.16), d: 0.08, p: [r3(x + sx * (gab.win[0] / 2 + 0.03)), r3(wy), r3(wz - 0.05)] }, 'gablet window');
  for (const sy of [-1, 1]) add({ s: 'box', m: 'timber', t: st.frameTint, w: r3(gab.win[0] + 0.3), h: 0.1, d: 0.1, p: [r3(x), r3(wy + sy * (gab.win[1] / 2 + 0.03)), r3(wz - 0.065)] }, 'gablet window');
  add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.06, h: gab.win[1], d: 0.05, p: [r3(x), r3(wy), r3(wz - 0.05)] }, 'gablet window');   // (frame backs at −1, −1.5, −2.5 cm: none share a plane)
}

/** A weather vane on the ridge end away from the chimney: post, compass arms, a pointer with a tail fin. */
function weatherVane(g, h, roofK, add, V) {
  const sign = h.seed % 2 ? -1 : 1, rl = g.kind === 'hip' ? g.rl : g.len - 1;
  const along = sign * Math.max(0, rl / 2), [x, z] = g.alongX ? [g.cx + along, g.cz] : [g.cx, g.cz + along];
  const y = g.top + g.rise + g.th + 0.1, top = y + V.h;
  add({ s: 'cyl', m: 'iron', t: '#ffffff', rt: 0.03, rb: 0.045, h: V.h, n: 6, p: [r3(x), r3(y + V.h / 2), r3(z)] }, 'weather vane');
  for (const a of [0, Math.PI / 2]) add({ s: 'box', m: 'iron', t: '#ffffff', w: V.arm, h: 0.025, d: 0.025, p: [r3(x), r3(top - 0.3), r3(z)], r: [0, a, 0] }, 'weather vane');
  const yaw = ((h.seed * 37) % 628) / 100;
  add({ s: 'box', m: 'iron', t: '#e8c070', w: 0.03, h: 0.03, d: V.len, p: [r3(x), r3(top), r3(z)], r: [0, r3(yaw), 0] }, 'weather vane');
  const c = Math.cos(yaw), s = Math.sin(yaw), back = -V.len / 2;
  add({ s: 'tri', m: 'iron', t: '#e8c070', pts: [[r3(x + s * back), r3(top), r3(z + c * back)], [r3(x + s * (back + 0.3)), r3(top), r3(z + c * (back + 0.3))], [r3(x + s * back), r3(top + 0.26), r3(z + c * back)]] }, 'weather vane');
  add({ s: 'cone', m: 'iron', t: '#e8c070', rb: 0.07, h: 0.18, n: 4, p: [r3(x - s * back), r3(top), r3(z - c * back)], r: [Math.PI / 2, r3(yaw), 0] }, 'weather vane');
  add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.06, p: [r3(x), r3(top + 0.08), r3(z)] }, 'weather vane');
}

/** A fishing net hung out to dry on a blank side wall: a pole on two pegs, a mesh of cords, a row of floats. */
function wallNet(spot, floorY, add, N, C) {
  const [nx, nz] = spot.n, yaw = r3(Math.atan2(nx, nz)), ux = nz, uz = -nx;   // u = along the wall
  const at = (a, y, o) => [r3(spot.e[0] + ux * a + nx * o), r3(y), r3(spot.e[1] + uz * a + nz * o)];
  const y0 = floorY + N.y, y1 = y0 + N.h;
  for (let i = 0; i <= N.cols; i++) add({ s: 'box', m: 'cloth', t: N.tint, w: 0.025, h: r3(N.h - (i % 2) * 0.12), d: 0.02, p: at(-N.w / 2 + N.w * i / N.cols, y1 - (N.h - (i % 2) * 0.12) / 2, 0.05), r: [0, yaw, 0] }, 'net');
  for (let j = 0; j < N.rows; j++) add({ s: 'box', m: 'cloth', t: N.tint, w: r3(N.w * (0.9 + 0.1 * (j / N.rows))), h: 0.025, d: 0.02, p: at(0, y1 - 0.08 - (N.h - 0.2) * j / (N.rows - 1), 0.075), r: [0, yaw, 0] }, 'net');
  add({ s: 'box', m: 'timber', t: '#e8d0b0', w: r3(N.w + 0.5), h: 0.09, d: 0.09, p: at(0, y1 + 0.04, 0.16), r: [0, yaw, 0] }, 'net pole');
  for (const sa of [-1, 1]) add({ s: 'box', m: 'timber', t: '#d8c0a0', w: 0.07, h: 0.07, d: 0.14, p: at(sa * (N.w / 2 + 0.1), y1 + 0.04, 0.07), r: [0, yaw, 0] }, 'net pole');
  for (let i = 0; i < 4; i++) add({ s: 'blob', m: 'cloth', t: i % 2 ? '#f0e8d8' : '#e0903a', rad: 0.07, p: at(-N.w / 2 + N.w * (i + 0.5) / 4, y1 - 0.1, 0.12) }, 'net float');
}

/** Two oars crossed on a blank side wall. */
function wallOars(spot, floorY, add, C) {
  const [nx, nz] = spot.n, yaw = Math.atan2(nx, nz), ux = nz, uz = -nx, y = floorY + 1.55;
  [[0.55, 0.06], [-0.55, 0.11]].forEach(([roll, o]) => {
    const p = [spot.e[0] + nx * o, y, spot.e[1] + nz * o];
    add({ s: 'box', m: 'timber', t: '#ecd4b0', w: 2.3, h: 0.06, d: 0.05, p: p.map(r3), r: [0, r3(yaw), r3(roll)] }, 'oar');
    const bl = 1.05, bx = Math.cos(roll) * bl, by = Math.sin(roll) * bl;
    add({ s: 'box', m: 'paint', t: roll > 0 ? '#3f6f9a' : '#9a4a3a', w: 0.6, h: 0.18, d: 0.03, p: [r3(p[0] + ux * bx), r3(p[1] + by), r3(p[2] + uz * bx)], r: [0, r3(yaw), r3(roll)] }, 'oar');
  });
}

/** Pyramid (tower) roof: four triangles + eave boards, a finial at the point. */
function pyramidRoof(R, top, roofK, st, L, add) {
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, e = roofK.eave;
  const rise = Math.max(W, D) * 0.9, y0 = top + 0.55;
  add({ s: 'cone', m: roofK.look, t: roofK.tint, rb: r3(Math.hypot(W / 2 + e, D / 2 + e)), h: r3(rise), n: 4, p: [r3(cx), r3(y0 + rise / 2), r3(cz)], r: [0, Math.PI / 4, 0] }, 'roof');
  add({ s: 'cyl', m: 'iron', t: '#ffffff', rt: 0.03, rb: 0.06, h: 1.0, n: 6, p: [r3(cx), r3(y0 + rise + 0.45), r3(cz)] }, 'finial');
  add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.12, p: [r3(cx), r3(y0 + rise + 0.95), r3(cz)] }, 'finial');
  return { kind: 'pyramid', alongX: true, len: W, span: D, rise, cx, cz, top: y0 };
}

/** Dormer windows on the front slope of a long gable roof. */
function dormers(g, h, st, L, roofK, add, DS, S) {
  const n = g.len >= 9 ? 2 : 1, dw = DS.dormer.w, dh = DS.dormer.h;
  const tanA = g.rise / (g.span / 2);
  const dFront = g.span / 2 - 0.55;                           // front face this far from the ridge line
  const baseY = g.top + (g.span / 2 - dFront) * tanA;
  const dBack = Math.max(0.2, (g.top + g.rise - baseY - dh) / tanA);
  const depth = dFront - dBack;
  for (let i = 0; i < n; i++) {
    const x = g.cx - g.len / 2 + g.len * (i + 0.5) / n, zf = g.cz - dFront;
    add({ s: 'box', m: st.wall === 'stone' ? 'stone' : st.wall, t: L.plaster, w: dw, h: dh, d: r3(depth), p: [r3(x), r3(baseY + dh / 2), r3(zf + depth / 2)] }, 'dormer');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: r3(dw + 0.08), h: 0.12, d: 0.14, p: [r3(x), r3(baseY + 0.06), r3(zf - 0.03)] }, 'dormer');
    for (const sx of [-1, 1]) add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.12, h: dh, d: 0.14, p: [r3(x + sx * (dw / 2 - 0.02)), r3(baseY + dh / 2), r3(zf - 0.03)] }, 'dormer');
    add({ s: 'quad', m: 'glass', t: S.glassTint, w: r3(dw * 0.62), h: r3(dh * 0.62), p: [r3(x), r3(baseY + dh * 0.5), r3(zf - 0.02)], r: [0, Math.PI, 0] }, 'dormer window');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.08, h: r3(dh * 0.62), d: 0.06, p: [r3(x), r3(baseY + dh * 0.5), r3(zf - 0.05)] }, 'dormer');
    // its own little gable roof, ridge running back into the main roof
    const rr = 0.5, a = Math.atan2(rr, dw / 2 + 0.15), sl = (dw / 2 + 0.2) / Math.cos(a), len = depth + 0.3;
    for (const sx of [-1, 1]) {
      const mid = sl / 2, nY = Math.cos(a), th = 0.14;
      add({ s: 'box', m: roofK.look, t: roofK.tint, under: roofK.under, w: r3(sl), h: th, d: r3(len + (sx > 0 ? 0.02 : 0)), p: [r3(x + sx * Math.cos(a) * mid - sx * Math.sin(a) * th / 2 * 0), r3(baseY + dh + rr - Math.sin(a) * mid + nY * th / 2), r3(zf + len / 2 - 0.2)], r: [0, 0, r3(-sx * a)] }, 'dormer roof');
    }
    add({ s: 'tri', m: st.gable, t: st.gable === st.wall ? L.plaster : '#ffffff', pts: [[r3(x - dw / 2), r3(baseY + dh), r3(zf + 0.01)], [r3(x + dw / 2), r3(baseY + dh), r3(zf + 0.01)], [r3(x), r3(baseY + dh + rr), r3(zf + 0.01)]] }, 'dormer');
  }
}

/** A little pitched canopy over a door on two brackets. */
function canopy(x, z, floorY, roofK, st, add, c) {
  const y = floorY + c.y, a = Math.atan2(c.rise, c.d), sl = c.d / Math.cos(a) + 0.1;
  add({ s: 'box', m: roofK.look === 'thatch' ? 'shingles' : roofK.look, t: '#ffffff', under: 'planks', w: c.w, h: 0.1, d: r3(sl), p: [r3(x), r3(y + c.rise / 2), r3(z - c.d / 2)], r: [r3(-a), 0, 0] }, 'door canopy');
  for (const sx of [-1, 1]) {
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.1, h: 0.1, d: r3(c.d), p: [r3(x + sx * (c.w / 2 - 0.17)), r3(y - 0.05), r3(z - c.d / 2)] }, 'canopy bracket');
    add({ s: 'box', m: 'timber', t: st.frameTint, w: 0.08, h: 0.1, d: r3(c.d * 0.9), p: [r3(x + sx * (c.w / 2 - 0.17)), r3(y - 0.3), r3(z - c.d * 0.35)], r: [0.75, 0, 0] }, 'canopy bracket');
  }
}

/** A wall lantern on an iron bracket. */
function wallLantern(x, y, z, add, c) {
  const o = c.out;
  add({ s: 'box', m: 'iron', t: '#ffffff', w: 0.05, h: 0.05, d: o, p: [r3(x), r3(y + 0.32), r3(z - o / 2)] }, 'lantern bracket');
  add({ s: 'box', m: 'iron', t: '#ffffff', w: 0.16, h: 0.06, d: 0.16, p: [r3(x), r3(y - 0.02), r3(z - o)] }, 'lantern');
  add({ s: 'box', m: 'glass', t: '#ffe2a0', w: 0.13, h: 0.24, d: 0.13, p: [r3(x), r3(y + 0.13), r3(z - o)] }, 'lantern glass');
  add({ s: 'cone', m: 'iron', t: '#ffffff', rb: 0.14, h: 0.14, n: 4, p: [r3(x), r3(y + 0.32), r3(z - o)], r: [0, Math.PI / 4, 0] }, 'lantern');
}

/** Where a shop sign hangs along the front: beside the door (toward the house's middle when the door is at an end). */
/** Does this house hang its shop sign from a post? (one storey, a trade, and a front yard deep enough: h.front) */
export function signPost(h, S) { return h.storeys === 1 && (h.front ?? 0) >= S.decoSizes.sign.post + 0.5; }
export function signX(h, sz, doorLX, W, wc) { const dir = h.door.cell + 1 < wc ? 1 : -1; return r3(Math.max(-W / 2 + 0.35, Math.min(W / 2 - 0.35, doorLX + dir * sz.side))); }
const SIGN_BOARDS = ['square', 'round', 'shield', 'arch'];
/**
 * A hanging shop sign (owner 2026-11-30: "signs are present but they don't reach out from the house very far"): a
 * wall plate, an iron arm reaching `arm` m out over the street, a diagonal brace and a scroll under it, a knob on its
 * end, and the board hanging on two chains from a bar — its shape and paint from the trade (styles.json trades), the
 * emblem painted on both faces so it reads from up and down the street. z = the wall's face, y = the arm's height.
 */
function shopSign(h, L, S, add, { doorLX, W, wc, z, y, post = null, fit = null }) {
  const T = S.trades[L.trade], sz = S.decoSizes.sign;
  // the emblem: on the first sign sheet (signCells) or the trades sheet (signCells.more: butcher, cooper, potter… 2026-11-30)
  const M = S.signCells.more, inMore = !S.signCells.items.includes(T.sign) && M?.items.includes(T.sign);
  const items = inMore ? M.items : S.signCells.items, [sc0, sc1] = inMore ? M.grid : S.signCells.grid, signLook = inMore ? M.look : 'sign';
  const cell = items.indexOf(T.sign);
  if (cell < 0) throw new Error(`housekit: the sign "${T.sign}" is not painted on the atlas (styles.json signCells)`);
  const board = T.board || 'square';
  if (!SIGN_BOARDS.includes(board)) throw new Error(`housekit: trade "${L.trade}" has an unknown sign board "${board}" (${SIGN_BOARDS.join(' / ')})`);
  const x = signX(h, sz, doorLX, W, wc), A = sz.arm, iron = '#ffffff';
  if (post != null) {
    // a sign post: a stout timber post `post` m out from the wall with a cap; the arm leaves it toward the street
    const pz = z - sz.post, pw = sz.postW, ph = y + 0.25 - post;
    add({ s: 'box', m: 'timber', t: '#d8c0a4', w: pw, h: r3(ph), d: pw, p: [x, r3(post + ph / 2), r3(pz)] }, 'sign post');
    add({ s: 'cone', m: 'shingles', t: '#ffffff', rb: r3(pw * 0.95), h: 0.22, n: 4, p: [x, r3(post + ph + 0.11), r3(pz)], r: [0, Math.PI / 4, 0] }, 'sign post');
    z = pz - pw / 2;
  } else add({ s: 'box', m: 'iron', t: '#d8d8d8', w: 0.12, h: r3(sz.brace + 0.14), d: 0.04, p: [x, r3(y - sz.brace / 2 + 0.05), r3(z - 0.02)] }, 'sign bracket');
  add({ s: 'box', m: 'iron', t: iron, w: 0.06, h: 0.07, d: r3(A), p: [x, r3(y), r3(z - A / 2)] }, 'sign arm');
  add(beam([x, y - sz.brace, z - 0.04], [x, y - 0.03, z - A * 0.6], 0.05, 0.05, 'iron', iron), 'sign brace');
  // the scroll: most of a circle between the arm and the brace
  const cz = z - A * 0.28, cy = y - sz.curl - 0.04, at = th => [x, cy + sz.curl * Math.sin(th), cz + sz.curl * Math.cos(th)];
  for (let i = 0; i < 6; i++) add(beam(at(Math.PI / 2 + i * Math.PI * 5 / 18), at(Math.PI / 2 + (i + 1) * Math.PI * 5 / 18), 0.035, 0.035, 'iron', iron), 'sign scroll');
  add({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.055, p: [x, r3(y), r3(z - A - 0.03)] }, 'sign arm');
  // the board on its bar and chains
  const sc = fit == null ? 1 : Math.min(1, (y - 0.235 - fit) / (sz.h + 0.08)), bw = r3(sz.w * sc), bh = r3(sz.h * sc), th = sz.thick, bz = z - sz.inset - bw / 2, yr = y - 0.165, by = yr - 0.03 - bh / 2 - 0.04;
  for (const o of [-1, 1]) add({ s: 'box', m: 'iron', t: '#d0d0d0', w: 0.03, h: 0.1, d: 0.03, p: [x, r3(y - 0.085), r3(bz + o * (bw / 2 - 0.08))] }, 'sign chain');
  add({ s: 'box', m: 'timber', t: '#c8a888', w: 0.06, h: 0.06, d: r3(bw + 0.12), p: [x, r3(yr), r3(bz)] }, 'sign bar');
  const paint = T.paint || '#d0b496', Hh = (bh + 0.08) / 2, Ww = (bw + 0.08) / 2, stand = [0, 0, Math.PI / 2];   // (a prism stood up: its outline is [up, along])
  let k = 0.86, dy = 0;
  if (board === 'square') add({ s: 'box', m: 'paint', t: paint, w: th, h: r3(bh + 0.08), d: r3(bw + 0.08), p: [x, r3(by), r3(bz)] }, 'sign board');
  else if (board === 'round') { add({ s: 'cyl', m: 'paint', t: paint, rt: r3(Hh), rb: r3(Hh), h: th, n: 16, p: [x, r3(by), r3(bz)], r: stand }, 'sign board'); k = 0.7; }
  else if (board === 'shield') { add({ s: 'prism', m: 'paint', t: paint, pts: [[Hh, -Ww], [Hh, Ww], [-Hh * 0.3, Ww], [-Hh, 0], [-Hh * 0.3, -Ww]].map(([a, b]) => [r3(a), r3(b)]), h: th, p: [x, r3(by), r3(bz)], r: stand }, 'sign board'); k = 0.72; dy = 0.07; }
  else {
    const pts = [[-Hh, -Ww], [-Hh, Ww]];
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push([Hh - Ww + Ww * Math.sin(a), Ww * Math.cos(a)]); }
    add({ s: 'prism', m: 'paint', t: paint, pts: pts.map(([a, b]) => [r3(a), r3(b)]), h: th, p: [x, r3(by), r3(bz)], r: stand }, 'sign board'); k = 0.8; dy = -0.05;
  }
  for (const sx of [-1, 1]) add({ s: 'quad', m: signLook, t: '#ffffff', w: r3(bw * k), h: r3(bh * k), fit: [cell % sc0, Math.floor(cell / sc0), sc0, sc1], p: [r3(x + sx * (th / 2 + 0.008)), r3(by + dy), r3(bz)], r: [0, r3(sx * Math.PI / 2), 0] }, 'sign');
}

/** What lies on a counter or a stall (styles.json market.goods): n things of one kind spread from x0 to x1 on top at y. */
export function goodsParts(G, n, r, { x0, x1, y, z, depth = 0.3 }) {
  const out = [], sz = G.size;
  for (let k = 0; k < n; k++) {
    const x = x0 + (x1 - x0) * (k + 0.5) / n, zz = z + (r() - 0.5) * depth * 0.4, t = G.t[Math.floor(r() * G.t.length)];
    if (G.s === 'blob') out.push({ s: 'blob', m: G.m, t, rad: sz[0], ...(G.sc ? { sc: G.sc } : {}), p: [r3(x), r3(y + sz[0] * 0.8 * (G.sc?.[1] ?? 1)), r3(zz)], tag: 'goods' });
    else if (G.s === 'cyl') out.push({ s: 'cyl', m: G.m, t, rt: sz[0], rb: r3(sz[0] * 0.9), h: sz[1], n: 8, p: [r3(x), r3(y + sz[1] / 2), r3(zz)], tag: 'goods' });
    else if (G.s === 'box') out.push({ s: 'box', m: G.m, t, w: sz[0], h: sz[1], d: sz[2], p: [r3(x), r3(y + sz[1] / 2), r3(zz)], r: [0, r3((r() - 0.5) * 0.4), 0], tag: 'goods' });
    else throw new Error(`housekit: goods shape "${G.s}" (blob / cyl / box)`);
  }
  return out;
}

/**
 * A shop front (house record `shopFront`, market streets and squares): every ground-floor front cell but the door (and
 * an open bay) gets an open counter under its window with the trade's goods on it (within a step of the wall, so it
 * stays inside the house's own footprint rule) and a striped cloth awning on iron brackets above head height.
 */
function shopFrontParts(h, L, S, add, { W, D, C, wc, openFront, floorY, groundY, signX: sgx }) {
  const F = S.shopFront, K = F.counter, A = F.awning, T = S.trades[L.trade];
  const G = S.market.goods[T.goods];
  if (!G) throw new Error(`housekit: trade "${L.trade}" names goods "${T.goods}" that market.goods does not have`);
  const r = rngFor(h.seed, 'shopfront'), cols = A.colours[Math.floor(r() * A.colours.length)];
  const a = Math.atan2(A.drop, A.out), sl = Math.hypot(A.out, A.drop);
  for (let i = openFront; i < wc; i++) {
    if (i === h.door.cell) continue;
    const xc = -W / 2 + C * (i + 0.5), cw = C - 2 * K.inset, top = floorY + K.h, zc = -D / 2 - K.gap - K.d / 2;
    add({ s: 'box', m: K.look, t: K.tint, w: r3(cw), h: r3(top - groundY), d: K.d, p: [r3(xc), r3((top + groundY) / 2), r3(zc)] }, 'shop counter');
    add({ s: 'box', m: K.top[0], t: K.top[1], w: r3(cw + 0.06), h: 0.06, d: r3(K.d + 0.04), p: [r3(xc), r3(top + 0.03), r3(zc)] }, 'shop counter top');
    for (const p of goodsParts(G, G.n, r, { x0: xc - cw / 2 + 0.12, x1: xc + cw / 2 - 0.12, y: top + 0.06, z: zc, depth: K.d })) add(p, 'shop goods');
    // the awning (a one-storey shop's sign hangs where this cell's awning would be: that cell has none)
    if (sgx != null && Math.abs(sgx - xc) < C / 2) continue;
    const aw = C - 2 * A.inset, n = Math.max(2, Math.round(aw / A.stripe)), sw = aw / n, y0 = floorY + A.y;
    for (let j = 0; j < n; j++) {
      const x = xc - aw / 2 + sw * (j + 0.5), t = cols[j % 2];
      add({ s: 'box', m: 'cloth', t, w: r3(sw), h: r3(A.thick + (j % 2) * 0.012), d: r3(sl), p: [r3(x), r3(y0 - A.drop / 2), r3(-D / 2 - A.out / 2)], r: [r3(-a), 0, 0] }, 'shop awning cloth');
      add({ s: 'box', m: 'cloth', t, w: r3(sw), h: A.valance, d: r3(0.03 + (j % 2) * 0.012), p: [r3(x), r3(y0 - A.drop - A.valance / 2 + 0.02), r3(-D / 2 - A.out + 0.02)] }, 'shop awning cloth');
    }
    for (const o of [-1, 1]) add(beam([xc + o * (aw / 2 - 0.1), y0 - 0.45, -D / 2 - 0.02], [xc + o * (aw / 2 - 0.1), y0 - A.drop - 0.03, -D / 2 - A.out + 0.12], 0.04, 0.04, 'iron', '#ffffff'), 'awning bracket');
  }
}

/** Firewood stacked against the back wall under a small lean-to. */
function woodpile(x, floorY, z, add, seed) {
  const r = rngFor(seed, 'woodpile'), logs = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) logs.push([x - 0.6 + i * 0.36 + (row % 2) * 0.18, floorY + 0.16 + row * 0.3]);
  for (const [lx, ly] of logs) add({ s: 'cyl', m: 'timber', t: ['#ecd4b4', '#e0c8a8', '#f8e4c8'][Math.floor(r() * 3)], rt: 0.15, rb: 0.15, h: 0.95, n: 6, p: [r3(lx), r3(ly), r3(z + 0.55)], r: [Math.PI / 2, 0, 0] }, 'woodpile');
  add({ s: 'box', m: 'shingles', t: '#ffffff', w: 1.7, h: 0.08, d: 1.25, p: [r3(x), r3(floorY + 1.35), r3(z + 0.55)], r: [0.35, 0, 0] }, 'woodpile roof');
  for (const sx of [-1, 1]) add({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.1, h: 1.2, d: 0.1, p: [r3(x + sx * 0.78), r3(floorY + 0.6), r3(z + 1.08)] }, 'woodpile post');
}

// ---------------------------------------------------------------- yards and streets (WORLD frame parts)

/** One yard edge: wood fence, hedge or low stone wall, cut into ~2.6 m bays that follow the ground. */
export function describeFence(f, S, ctx) {
  const parts = [], dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], L = Math.hypot(dx, dz); if (L < 0.4) return parts;
  const yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(L / 2.6)), seg = L / n, F = S.fences;
  for (let i = 0; i < n; i++) {
    const mx = f.a[0] + dx * (i + 0.5) / n, mz = f.a[1] + dz * (i + 0.5) / n, y = (ctx.groundAt ? ctx.groundAt(mx, mz) : (f.y ?? 0)) - 0.05;
    if (f.kind === 'stone') {
      parts.push({ s: 'box', m: F.stone.look, t: F.stone.tint, w: F.stone.w, h: F.stone.h, d: r3(seg + 0.05), p: [r3(mx), r3(y + F.stone.h / 2), r3(mz)], r: [0, r3(yaw), 0], tag: 'stone wall' });
      parts.push({ s: 'box', m: F.stone.cap, t: F.stone.capTint, w: r3(F.stone.w + 0.12), h: 0.12, d: r3(seg + 0.08), p: [r3(mx), r3(y + F.stone.h + 0.05), r3(mz)], r: [0, r3(yaw), 0], tag: 'stone wall' });
    } else if (f.kind === 'hedge') {
      parts.push({ s: 'box', m: 'ivy', t: F.hedge.tint, w: F.hedge.w, h: F.hedge.h, d: r3(seg + 0.1), p: [r3(mx), r3(y + F.hedge.h / 2), r3(mz)], r: [0, r3(yaw), 0], tag: 'hedge' });
      parts.push({ s: 'blob', m: 'ivy', t: F.hedge.tint, rad: r3(F.hedge.w * 0.62), p: [r3(mx), r3(y + F.hedge.h), r3(mz)], tag: 'hedge' });
    } else if (f.kind === 'picket') {
      // a painted picket fence: a post at each bay end (one per joint), two rails behind, pointed palings
      const P = F.picket, sx = Math.sin(yaw), sz = Math.cos(yaw), nx = sz, nz = -sx, np = Math.max(2, Math.round(seg / P.every));
      for (const t of i === 0 ? [-0.5, 0.5] : [0.5]) {
        parts.push({ s: 'box', m: 'paint', t: P.postTint, w: P.post, h: r3(P.h + 0.12), d: P.post, p: [r3(mx + sx * t * seg), r3(y + (P.h + 0.12) / 2), r3(mz + sz * t * seg)], r: [0, r3(yaw), 0], tag: 'picket post' });
        parts.push({ s: 'blob', m: 'paint', t: P.postTint, rad: r3(P.post * 0.62), p: [r3(mx + sx * t * seg), r3(y + P.h + 0.16), r3(mz + sz * t * seg)], tag: 'picket post' });
      }
      for (const k of [0.28, 0.7]) parts.push({ s: 'box', m: 'paint', t: P.postTint, w: 0.04, h: 0.08, d: r3(seg - P.post), p: [r3(mx + nx * (P.w / 2 - 0.03)), r3(y + P.h * k), r3(mz + nz * (P.w / 2 - 0.03))], r: [0, r3(yaw), 0], tag: 'picket rail' });
      for (let k = 0; k < np; k++) {
        const t = -0.5 + (k + 0.5) / np, px = mx + sx * t * seg, pz = mz + sz * t * seg, ph = P.h - 0.1;
        if (Math.abs(t * seg) > seg / 2 - P.post / 2 - P.paling / 2) continue;      // (not inside a post)
        parts.push({ s: 'box', m: 'paint', t: P.tint, w: 0.03, h: r3(ph), d: P.paling, p: [r3(px), r3(y + ph / 2), r3(pz)], r: [0, r3(yaw), 0], tag: 'picket' });
        parts.push({ s: 'cone', m: 'paint', t: P.tint, rb: r3(P.paling * 0.62), h: 0.12, n: 4, p: [r3(px), r3(y + ph + 0.055), r3(pz)], r: [0, r3(yaw + Math.PI / 4), 0], tag: 'picket' });
      }
    } else if (f.kind === 'wire' && F.wire) {
      // a stock fence (2026-12-02): round timber posts every bay end, plain wire strands, a barbed top strand
      const P = F.wire, sx = Math.sin(yaw), sz = Math.cos(yaw);
      for (const t of i === 0 ? [-0.5, 0.5] : [0.5]) parts.push({ s: 'cyl', m: 'timber', t: P.postTint, rt: r3(P.post / 2), rb: r3(P.post / 2 + 0.01), h: P.h, n: 6, p: [r3(mx + sx * t * seg), r3(y + P.h / 2), r3(mz + sz * t * seg)], tag: 'wire post' });
      for (let k = 0; k < P.strands; k++) parts.push({ s: 'box', m: 'iron', t: k === P.strands - 1 ? '#8a8e92' : P.tint, w: 0.02, h: 0.02, d: r3(seg), p: [r3(mx), r3(y + P.h * (0.25 + 0.7 * k / (P.strands - 1))), r3(mz)], r: [0, r3(yaw), 0], tag: 'fence wire' });
    } else {
      const W_ = F.wood, ny = Math.max(1, Math.round(seg / 1.3));
      for (let j = 0; j <= ny; j++) { const t = -0.5 + j / ny; parts.push({ s: 'box', m: 'timber', t: '#e8d4bc', w: W_.post, h: W_.h, d: W_.post, p: [r3(mx + Math.sin(yaw) * t * seg), r3(y + W_.h / 2), r3(mz + Math.cos(yaw) * t * seg)], r: [0, r3(yaw), 0], tag: 'fence' }); }
      for (let k = 0; k < W_.rails; k++) parts.push({ s: 'box', m: 'timber', t: '#f0dcc4', w: 0.06, h: 0.13, d: r3(seg + 0.05), p: [r3(mx), r3(y + W_.h * (0.4 + 0.42 * k)), r3(mz)], r: [0, r3(yaw), 0], tag: 'fence' });
    }
  }
  return parts;
}

/** A yard / street prop. Returns parts, or null when the kit does not draw this kind (the game places it). */
export function describeProp(p, S, ctx = {}) {
  const [x, z] = p.at, y = p.y ?? (ctx.groundAt ? ctx.groundAt(x, z) : 0), f = p.facing || 0, out = [];
  if (p.kind === 'garden') {
    out.push({ s: 'box', m: 'soil', t: '#7a5a40', w: 2.2, h: 0.25, d: 1.4, p: [r3(x), r3(y + 0.08), r3(z)], r: [0, r3(f), 0], tag: 'garden' });
    for (const o of [-0.7, 0, 0.7]) out.push({ s: 'blob', m: 'flowers', t: o === 0 ? '#c8e0a0' : '#ffffff', rad: 0.32, p: [r3(x + Math.cos(f) * o), r3(y + 0.36), r3(z - Math.sin(f) * o)], tag: 'garden' });
    return out;
  }
  if (p.kind === 'woodpile') { woodpile(0, 0, -0.55, (o, tag) => { o.tag = tag; out.push(o); }, Math.round(x * 31 + z * 17)); return out.map(o => moveTo(o, x, y, z, f)); }
  if (p.kind === 'washing') {
    for (const sx of [-1, 1]) out.push(moveTo({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.1, h: 1.9, d: 0.1, p: [sx * 1.4, 0.95, 0], tag: 'washing line' }, x, y, z, f));
    out.push(moveTo({ s: 'box', m: 'iron', t: '#d0d0d0', w: 2.8, h: 0.02, d: 0.02, p: [0, 1.8, 0], tag: 'washing line' }, x, y, z, f));
    ['#e8e0d0', '#9ab0d0', '#d09a8a'].forEach((t, i) => out.push(moveTo({ s: 'box', m: 'cloth', t, w: 0.6, h: 0.7, d: 0.03, p: [-0.8 + i * 0.8, 1.42, 0], tag: 'washing' }, x, y, z, f)));
    return out;
  }
  if (p.kind === 'coop') {
    out.push(moveTo({ s: 'box', m: 'planks', t: '#f0dcc4', w: 1.2, h: 0.8, d: 0.9, p: [0, 0.6, 0], tag: 'coop' }, x, y, z, f));
    out.push(moveTo({ s: 'box', m: 'shingles', t: '#ffffff', w: 1.4, h: 0.08, d: 1.1, p: [0, 1.08, 0], r: [0.2, 0, 0], tag: 'coop' }, x, y, z, f));
    for (const [ox, oz] of [[-0.5, -0.35], [0.5, -0.35], [-0.5, 0.35], [0.5, 0.35]]) out.push(moveTo({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.08, h: 0.3, d: 0.08, p: [ox, 0.15, oz], tag: 'coop' }, x, y, z, f));
    return out;
  }
  if (p.kind === 'fountain') {
    const pp = S.props.fountain;
    out.push({ s: 'kit', kit: pp[0], id: pp[1], p: [r3(x), r3(y), r3(z)], r: [0, 0, 0], sc: [pp[2], pp[2], pp[2]], cells: S.kitCells.town, tag: 'fountain' });
    out.push({ s: 'cyl', m: 'water', t: '#8ab8d8', rt: r3(pp[2] * 0.86), rb: r3(pp[2] * 0.86), h: 0.1, n: 24, p: [r3(x), r3(y + pp[2] * 0.33), r3(z)], tag: 'fountain water' });
    return out;
  }
  const trade = TRADE_PROPS[p.kind];                      // trades, industry and farm pieces (js/trades.js, 2026-11-30)
  if (trade) return trade(rngFor(Math.round(x * 31 + z * 17) >>> 0, p.kind), p).parts.map(o => moveTo(o, x, y, z, f));
  const made = PROPS[p.kind];
  if (made) { made(out, S, rngFor(Math.round(x * 31 + z * 17) >>> 0, p.kind), p); return out.map(o => moveTo(o, x, y, z, f)); }
  const pp = p.kind === 'stall' && p.colour === 'green' ? S.props['stall-green'] : S.props[p.kind];
  if (!pp) return null;
  const cells = p.kind === 'lantern' ? S.lanternLook.town : S.kitCells[pp[0]];
  out.push({ s: 'kit', kit: pp[0], id: pp[1], p: [r3(x), r3(y), r3(z)], r: [0, r3(f), 0], sc: [pp[2], pp[2], pp[2]], cells, tag: p.kind });
  return out;
}
// Props the kit makes from its own shapes (local frame: x along the prop's front, y up from the ground, −z its front)
const P_ = (o, tag) => ({ ...o, tag });
const PROPS = {
  /** A market stall (styles.json market.stall): four posts, a counter at the front (local -z) with goods on it, a table
   *  behind with a crate, and a striped cloth canopy sloping to the front over the customers' heads. Its collider is
   *  w x d (layout.js colliderOf): everything below the canopy stands inside it. */
  marketstall(out, S, r) {
    const T = S.market.stall, w = T.w, d = T.d, [yb, yf] = T.roof, p = T.post;
    const cols = T.awnings[Math.floor(r() * T.awnings.length)], G = S.market.goods[pickWeighted(T.goods, r)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ph = sz < 0 ? yf : yb; out.push(P_({ s: 'box', m: 'timber', t: '#d8c0a4', w: p, h: r3(ph), d: p, p: [r3(sx * (w / 2 - p / 2)), r3(ph / 2), r3(sz * (d / 2 - p / 2))] }, 'stall post')); }
    out.push(P_({ s: 'box', m: 'planks', t: '#d8bc9c', w: r3(w - 2 * p - 0.02), h: T.counter, d: 0.55, p: [0, r3(T.counter / 2), r3(-d / 2 + 0.3)] }, 'stall counter'));
    out.push(P_({ s: 'box', m: 'paint', t: cols[0], w: r3(w - 2 * p + 0.04), h: 0.07, d: 0.62, p: [0, r3(T.counter + 0.035), r3(-d / 2 + 0.3)] }, 'stall counter'));
    out.push(P_({ s: 'box', m: 'planks', t: '#e0c8a8', w: r3(w - 2 * p - 0.3), h: 0.75, d: 0.45, p: [0, 0.375, r3(d / 2 - 0.3)] }, 'stall table'));
    out.push(P_({ s: 'box', m: 'planks', t: '#e8d0b0', w: 0.5, h: 0.42, d: 0.4, p: [r3(w / 2 - 0.65), 0.96, r3(d / 2 - 0.3)], r: [0, 0.2, 0] }, 'crate'));
    out.push(...goodsParts(G, G.n, r, { x0: -w / 2 + 0.3, x1: w / 2 - 0.3, y: T.counter + 0.07, z: -d / 2 + 0.3, depth: 0.5 }));
    // the canopy: stripes across, from the back posts' tops down past the front ones, a valance along its front edge
    const run = d + T.over, a = Math.atan2(yb - yf, d), sl = run / Math.cos(a), n = Math.max(3, Math.round((w + 0.2) / T.stripe)), sw = (w + 0.2) / n;
    const yFront = yb - Math.tan(a) * run, zc = d / 2 - run / 2, yc = yb - Math.tan(a) * run / 2 + 0.03;
    for (let j = 0; j < n; j++) {
      const x = -(w + 0.2) / 2 + sw * (j + 0.5), t = cols[j % 2];
      out.push(P_({ s: 'box', m: 'cloth', t, w: r3(sw), h: r3(0.05 + (j % 2) * 0.012), d: r3(sl), p: [r3(x), r3(yc), r3(zc)], r: [r3(-a), 0, 0] }, 'stall canopy'));
      out.push(P_({ s: 'box', m: 'cloth', t, w: r3(sw), h: T.valance, d: r3(0.03 + (j % 2) * 0.012), p: [r3(x), r3(yFront - T.valance / 2 + 0.04), r3(-d / 2 - T.over + 0.02)] }, 'stall canopy'));
    }
  },
  /** A market cross: stepped round base, a stone shaft, a capital and a cross head with a gilt knob. */
  marketcross(out, S) {
    const X = S.market.cross;
    X.steps.forEach((rr, i) => out.push(P_({ s: 'cyl', m: 'stone', t: ['#cfc7ba', '#d8d0c4', '#e0d8cc'][i % 3], rt: rr, rb: rr, h: X.step, n: 8, p: [0, r3(X.step * (i + 0.5)), 0] }, 'market cross')));
    const y0 = X.step * X.steps.length, w = X.w;
    out.push(P_({ s: 'box', m: 'stone', t: '#c8c0b2', w: r3(w * 1.6), h: 0.3, d: r3(w * 1.6), p: [0, r3(y0 + 0.15), 0] }, 'market cross'));
    out.push(P_({ s: 'box', m: 'stone', t: '#e0d8ca', w, h: X.shaft, d: w, p: [0, r3(y0 + 0.3 + X.shaft / 2), 0] }, 'market cross'));
    const yt = y0 + 0.3 + X.shaft;
    out.push(P_({ s: 'box', m: 'stone', t: '#c8c0b2', w: r3(w * 1.5), h: 0.2, d: r3(w * 1.5), p: [0, r3(yt + 0.1), 0] }, 'market cross'));
    out.push(P_({ s: 'box', m: 'stone', t: '#e8e0d2', w: r3(w * 0.7), h: 0.9, d: r3(w * 0.7), p: [0, r3(yt + 0.65), 0] }, 'market cross'));
    out.push(P_({ s: 'box', m: 'stone', t: '#e8e0d2', w: 0.8, h: r3(w * 0.66), d: r3(w * 0.66), p: [0, r3(yt + 0.75), 0] }, 'market cross'));
    out.push(P_({ s: 'blob', m: 'iron', t: '#e8c070', rad: 0.12, p: [0, r3(yt + 1.18), 0] }, 'market cross'));
  },
  /** A front-yard gate in a fence gap (local x along the fence, -z toward the lane): two capped posts and a picket
   *  leaf standing open into the yard, so the path to the door is clear. p.w = the gap (streetPlan.gate). */
  yardgate(out, S, r, p = {}) {
    const P = S.fences.picket, w = p.w ?? S.streetPlan.gate, hx = w / 2 + P.post / 2;
    for (const sx of [-1, 1]) {
      out.push(P_({ s: 'box', m: 'paint', t: P.postTint, w: r3(P.post + 0.03), h: r3(P.h + 0.25), d: r3(P.post + 0.03), p: [r3(sx * hx), r3((P.h + 0.25) / 2), 0] }, 'gate post'));
      out.push(P_({ s: 'blob', m: 'paint', t: P.postTint, rad: r3(P.post * 0.7), p: [r3(sx * hx), r3(P.h + 0.3), 0] }, 'gate post'));
    }
    // the leaf: hinged on the +x post, swung right back into the yard (+z), clear of the path
    const L = w - 0.06, th = 1.4, dx = Math.cos(th), dz = Math.sin(th), h0 = [w / 2 - 0.02, 0, 0.1], yaw = Math.atan2(dx, dz);
    for (const y of [0.25, 0.62]) out.push(beam([h0[0], y, h0[2]], [h0[0] + dx * L, y, h0[2] + dz * L], 0.04, 0.07, 'paint', P.postTint, 'gate'));
    const np = Math.max(3, Math.round(L / P.every));
    for (let k = 0; k < np; k++) { const t = (k + 0.5) / np; out.push(P_({ s: 'box', m: 'paint', t: P.tint, w: 0.03, h: r3(P.h - 0.2), d: P.paling, p: [r3(h0[0] + dx * L * t), r3((P.h - 0.2) / 2 + 0.06), r3(h0[2] + dz * L * t + 0.035)], r: [0, r3(yaw), 0] }, 'gate')); }
  },
  /** A field gate standing open: two stout posts 3 m apart and a five-bar gate swung back against the fence (local x
   *  runs along the fence, the opening is centred on the prop). */
  farmgate(out) {
    for (const sx of [-1, 1]) out.push(P_({ s: 'box', m: 'timber', t: '#d8c0a4', w: 0.24, h: 1.5, d: 0.24, p: [sx * 1.6, 0.75, 0] }, 'gate post'));
    for (const sx of [-1, 1]) out.push(P_({ s: 'box', m: 'timber', t: '#c8ac90', w: 0.3, h: 0.1, d: 0.3, p: [sx * 1.6, 1.53, 0] }, 'gate post cap'));
    const L = 2.9, hx = -1.48;
    for (let i = 0; i < 5; i++) out.push(P_({ s: 'box', m: 'timber', t: '#ecd8bc', w: 0.06, h: 0.09, d: L, p: [hx - 0.08, 0.25 + i * 0.22, -L / 2 - 0.15] }, 'gate bar'));
    for (const z of [-0.2, -L / 2 - 0.15, -L]) out.push(P_({ s: 'box', m: 'timber', t: '#e0c8ac', w: 0.07, h: 1.15, d: 0.1, p: [hx - 0.08, 0.7, z] }, 'gate stile'));
    out.push(P_({ s: 'box', m: 'timber', t: '#e0c8ac', w: 0.06, h: 0.09, d: 1.75, p: [hx - 0.08, 0.7, -L / 2 - 0.15], r: [0.72, 0, 0] }, 'gate brace'));
  },
  well(out) {
    out.push(P_({ s: 'cyl', m: 'fieldstone', t: '#d8d0c4', rt: 0.95, rb: 1.0, h: 0.85, n: 12, p: [0, 0.4, 0] }, 'well'));
    out.push(P_({ s: 'cyl', m: 'stone', t: '#b8b0a4', rt: 1.04, rb: 1.04, h: 0.12, n: 12, p: [0, 0.88, 0] }, 'well'));
    out.push(P_({ s: 'cyl', m: 'water', t: '#5a7a90', rt: 0.78, rb: 0.78, h: 0.04, n: 12, p: [0, 0.93, 0] }, 'well water'));
    for (const sx of [-1, 1]) out.push(P_({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.16, h: 2.2, d: 0.16, p: [sx * 0.88, 1.1, 0] }, 'well post'));
    out.push(P_({ s: 'cyl', m: 'timber', t: '#e8d0b0', rt: 0.09, rb: 0.09, h: 1.9, n: 6, p: [0, 1.75, 0], r: [0, 0, Math.PI / 2] }, 'well winch'));
    out.push(P_({ s: 'cyl', m: 'planks', t: '#d8bc9c', rt: 0.17, rb: 0.14, h: 0.3, n: 8, p: [0, 1.25, 0] }, 'bucket'));
    out.push(P_({ s: 'box', m: 'iron', t: '#c0c0c0', w: 0.02, h: 0.4, d: 0.02, p: [0, 1.55, 0] }, 'well rope'));
    for (const sz of [-1, 1]) out.push(P_({ s: 'box', m: 'shingles', t: '#ffffff', under: 'planks', w: sz > 0 ? 2.32 : 2.3, h: 0.08, d: 1.05, p: [0, 2.5, sz * 0.42], r: [sz * 0.62, 0, 0] }, 'well roof'));
  },
  haystack(out, S, r) {
    const k = 0.85 + r() * 0.3;
    out.push(P_({ s: 'cyl', m: 'thatch', t: '#f4e0a8', rt: r3(1.05 * k), rb: r3(1.15 * k), h: r3(1.3 * k), n: 10, p: [0, r3(0.62 * k), 0] }, 'haystack'));
    out.push(P_({ s: 'cone', m: 'thatch', t: '#ecd49a', rb: r3(1.12 * k), h: r3(1.1 * k), n: 10, p: [0, r3(1.8 * k), 0] }, 'haystack'));
    out.push(P_({ s: 'box', m: 'timber', t: '#d0b496', w: 0.08, h: 0.7, d: 0.08, p: [0, r3(2.4 * k), 0] }, 'haystack'));
  },
  netrack(out, S) {
    const N = S.nets;
    for (const sx of [-1, 1]) out.push(P_({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.14, h: 2.2, d: 0.14, p: [sx * 1.3, 1.1, 0] }, 'net rack'));
    out.push(P_({ s: 'box', m: 'timber', t: '#e8d0b0', w: 2.9, h: 0.1, d: 0.1, p: [0, 2.15, 0] }, 'net rack'));
    for (let i = 0; i <= N.cols; i++) out.push(P_({ s: 'box', m: 'cloth', t: N.tint, w: 0.025, h: r3(1.6 - (i % 2) * 0.15), d: 0.02, p: [r3(-1.15 + 2.3 * i / N.cols), r3(2.1 - (1.6 - (i % 2) * 0.15) / 2), 0.02] }, 'net'));
    for (let j = 0; j < N.rows; j++) out.push(P_({ s: 'box', m: 'cloth', t: N.tint, w: 2.3, h: 0.025, d: 0.02, p: [0, r3(2.02 - 1.4 * j / (N.rows - 1)), -0.02] }, 'net'));
    for (let i = 0; i < 5; i++) out.push(P_({ s: 'blob', m: 'cloth', t: i % 2 ? '#f0e8d8' : '#e0903a', rad: 0.07, p: [r3(-1 + i * 0.5), 2.0, -0.06] }, 'net float'));
  },
  fishrack(out) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(beam([sx * 1.2 + sz * 0.05, 0, sz * 0.55], [sx * 1.2 + sz * 0.05, 1.7, 0], 0.1, 0.1, 'timber', '#dcc4a8', 'fish rack'));
    out.push(P_({ s: 'cyl', m: 'timber', t: '#e8d0b0', rt: 0.05, rb: 0.05, h: 2.7, n: 6, p: [0, 1.62, 0], r: [0, 0, Math.PI / 2] }, 'fish rack'));
    for (let i = 0; i < 6; i++) {
      out.push(P_({ s: 'box', m: 'iron', t: '#d0d0d0', w: 0.015, h: 0.18, d: 0.015, p: [r3(-0.9 + i * 0.36), 1.5, 0] }, 'fish rack'));
      out.push(P_({ s: 'blob', m: 'iron', t: i % 2 ? '#c8d4dc' : '#b0bcc4', rad: 0.13, sc: [0.45, 1.6, 0.25], p: [r3(-0.9 + i * 0.36), 1.25, 0] }, 'fish'));
    }
  },
  boat(out, S, r) {
    // upside down on two trestles: the hull's outline (pointed both ends), a keel, the boat's paint
    const L = 3.2, B = 1.05, n = 6, pts = [];
    for (let i = 0; i <= n; i++) { const a = -L / 2 + L * i / n, w = B / 2 * Math.sqrt(Math.max(0, 1 - (2 * a / L) ** 2)); pts.push([r3(a), r3(-w)]); }
    for (let i = n - 1; i > 0; i--) { const a = -L / 2 + L * i / n, w = B / 2 * Math.sqrt(Math.max(0, 1 - (2 * a / L) ** 2)); pts.push([r3(a), r3(w)]); }
    const paint = ['#3f6f9a', '#9a4a3a', '#2f6a6a', '#e8e4dc'][Math.floor(r() * 4)];
    out.push(P_({ s: 'prism', m: 'paint', t: paint, top: ['planks', '#e8d0b0'], pts, h: 0.42, p: [0, 0.92, 0] }, 'boat'));
    out.push(P_({ s: 'box', m: 'timber', t: '#d0b496', w: r3(L * 0.92), h: 0.1, d: 0.1, p: [0, 1.17, 0] }, 'boat'));
    for (const sx of [-1, 1]) {
      out.push(P_({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.12, h: 0.1, d: 1.3, p: [sx * 0.85, 0.66, 0] }, 'trestle'));
      for (const sz of [-1, 1]) out.push(beam([sx * 0.85, 0, sz * 0.6], [sx * 0.85, 0.62, sz * 0.4], 0.08, 0.08, 'timber', '#d0b496', 'trestle'));
    }
  },
  lobsterpots(out, S, r) {
    const at = [[-0.45, 0.25, 0], [0.45, 0.25, 0.05], [0, 0.75, 0.02]];
    at.slice(0, 2 + (r() < 0.6 ? 1 : 0)).forEach(([x, y, z]) => {
      out.push(P_({ s: 'cyl', m: 'cloth', t: '#9a7a50', rt: 0.26, rb: 0.26, h: 0.82, n: 8, p: [x, y, z], r: [0, 0, Math.PI / 2] }, 'lobster pot'));
      for (const e of [-1, 1]) out.push(P_({ s: 'cyl', m: 'timber', t: '#c8a880', rt: 0.28, rb: 0.28, h: 0.05, n: 8, p: [r3(x + e * 0.38), y, z], r: [0, 0, Math.PI / 2] }, 'lobster pot'));
    });
  },
  rope(out) {
    out.push(P_({ s: 'cyl', m: 'cloth', t: '#c8a878', rt: 0.42, rb: 0.45, h: 0.16, n: 10, p: [0, 0.08, 0] }, 'rope coil'));
    out.push(P_({ s: 'cyl', m: 'cloth', t: '#b89868', rt: 0.34, rb: 0.36, h: 0.14, n: 10, p: [0, 0.22, 0] }, 'rope coil'));
    out.push(P_({ s: 'cyl', m: 'cloth', t: '#6a5a44', rt: 0.16, rb: 0.16, h: 0.02, n: 8, p: [0, 0.3, 0] }, 'rope coil'));
  },
  planter(out, S, r) {
    out.push(P_({ s: 'box', m: 'stone', t: '#d8d0c2', w: 1.7, h: 0.55, d: 0.6, p: [0, 0.27, 0] }, 'planter'));
    out.push(P_({ s: 'box', m: 'stone', t: '#b8b0a2', w: 1.8, h: 0.08, d: 0.7, p: [0, 0.58, 0] }, 'planter'));
    out.push(P_({ s: 'box', m: 'flowers', t: '#ffffff', w: 1.5, h: 0.08, d: 0.45, p: [0, 0.65, 0] }, 'planter'));
    for (let i = 0; i < 3; i++) out.push(P_({ s: 'blob', m: 'flowers', t: ['#ffffff', '#ffd8e0', '#fff0c0'][Math.floor(r() * 3)], rad: 0.24, p: [r3(-0.5 + i * 0.5), 0.78, 0] }, 'planter'));
  },
  signpost(out, S, r) {
    out.push(P_({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.16, h: 2.6, d: 0.16, p: [0, 1.3, 0] }, 'signpost'));
    out.push(P_({ s: 'cone', m: 'shingles', t: '#ffffff', rb: 0.2, h: 0.2, n: 4, p: [0, 2.7, 0], r: [0, Math.PI / 4, 0] }, 'signpost'));
    [[2.15, 0.3 + r() * 0.4, 1], [1.75, -0.6 - r() * 0.5, -1]].forEach(([y, yaw, dir]) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      out.push(P_({ s: 'box', m: 'planks', t: '#e8d0b0', w: 1.0, h: 0.24, d: 0.05, p: [r3(c * dir * 0.5), r3(y), r3(-s * dir * 0.5)], r: [0, r3(yaw), 0] }, 'signpost'));
      out.push(P_({ s: 'cone', m: 'planks', t: '#e8d0b0', rb: 0.12, h: 0.18, n: 3, p: [r3(c * dir * 1.08), r3(y), r3(-s * dir * 1.08)], r: [0, r3(yaw), r3(-dir * Math.PI / 2)], sc: [1, 1, 0.3] }, 'signpost'));
    });
  },
};

/** Every prop kind describeProp draws (Kenney pieces from styles.json `props` + the kit's own). */
export function propKinds(S) { return [...Object.keys(S.props).filter(k => !k.startsWith('_') && k !== 'stall-green'), 'garden', 'washing', 'coop', 'woodpile', ...Object.keys(PROPS), ...Object.keys(TRADE_PROPS)]; }

function moveTo(o, x, y, z, f) {
  const c = Math.cos(f), s = Math.sin(f), [lx, ly, lz] = o.p;
  o.p = [r3(x + lx * c + lz * s), r3(y + ly), r3(z - lx * s + lz * c)];
  o.r = [o.r?.[0] || 0, r3((o.r?.[1] || 0) + f), o.r?.[2] || 0];
  return o;
}

/** A terrace (retaining) wall under a level pad, with a cap. */
export function describeTerraceWall(w, S) {
  const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), hh = w.y1 - w.y0 + 0.5;
  const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
  return [
    { s: 'box', m: 'fieldstone', t: '#d0c8bc', w: 0.6, h: r3(hh), d: r3(L + 0.4), p: [r3(mx), r3(w.y0 - 0.5 + hh / 2), r3(mz)], r: [0, r3(yaw), 0], tag: 'terrace wall' },
    { s: 'box', m: 'stone', t: '#a8a096', w: 0.75, h: 0.14, d: r3(L + 0.5), p: [r3(mx), r3(w.y1 + 0.07), r3(mz)], r: [0, r3(yaw), 0], tag: 'terrace wall' },
  ];
}

/**
 * A bridge from a to b (WORLD frame), on the same atlas as the houses. b = { a:[x,z], b:[x,z], y (deck height at both
 * ends) or ya / yb, kind: 'wood' | 'stone', width, arch (how much the deck humps up in the middle, m), base (the
 * water / ground height under it: piers and posts go down to it), spans (stone: how many arches), rails (wood: false
 * for a jetty) }. Returns { parts, boxes (parapets / rails, for colliders), deck: [[x,y,z]…] the walked centre line,
 * width, length }. The deck, parapets and rails are each ONE piece that follows the hump (no joints to flicker).
 */
export function describeBridge(b, S) {
  if (b.broken) return brokenBridge(b, S);
  if (isMoreBridge(b.kind)) return describeMoreBridge(b, S);   // js/bridges.js + js/bridge-data.js
  const K = b.kind === 'stone' ? 'stone' : 'wood', B = S.bridges[K];
  const [ax, az] = b.a, dx = b.b[0] - ax, dz = b.b[1] - az, L = Math.hypot(dx, dz);
  const ya = b.ya ?? b.y ?? 0, yb = b.yb ?? b.y ?? ya, W = b.width ?? B.width, hump = b.arch ?? B.arch;
  const base = b.base ?? Math.min(ya, yb) - B.depth;
  const yaw = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, px = uz, pz = -ux;
  const yAt = u => ya + (yb - ya) * (u / L) + hump * Math.sin(Math.PI * u / L);
  const at = (lat, y, u) => [r3(ax + ux * u + px * lat), r3(y), r3(az + uz * u + pz * lat)];
  const n = Math.max(6, Math.ceil(L / 1.2)), us = Array.from({ length: n + 1 }, (_, i) => L * i / n);
  // a band following the deck: top edge at deck + hi, bottom at deck + lo, ends pulled in by `inset`
  const band = (lo, hi, inset = 0) => {
    const u2 = us.map(u => Math.min(L - inset, Math.max(inset, u)));
    return [...u2.map(u => [r3(u), r3(yAt(u) + hi)]), ...u2.slice().reverse().map(u => [r3(u), r3(yAt(u) + lo)])];
  };
  const R = [-Math.PI / 2, r3(yaw - Math.PI / 2), 0];
  const parts = [], boxes = [];
  const add = (o, tag) => { o.tag = tag; parts.push(o); return o; };
  const prism = (pts, thick, lat, look, tag, extra = {}) => add({ s: 'prism', m: look[0], t: look[1], pts, h: r3(thick), p: at(lat, 0, 0), r: R, ...extra }, tag);
  const railBoxes = (lat, thick, lo, hi) => { for (let i = 0; i < n; i++) { const u0 = us[i], u1 = us[i + 1], um = (u0 + u1) / 2, [cx, , cz] = at(lat, 0, um); boxes.push({ kind: 'bridge rail', at: [cx, cz], w: r3(thick), d: r3(u1 - u0), yaw: r3(yaw), y0: r3(Math.min(yAt(u0), yAt(u1)) + lo), y1: r3(Math.max(yAt(u0), yAt(u1)) + hi) }); } };
  if (K === 'stone') {
    // the body: deck line on top, arches cut out of the bottom down to the base
    const ab = B.abut, pw = B.pier, spans = b.spans ?? Math.max(1, Math.round((L - 2 * ab) / B.span));
    const ow = (L - 2 * ab - (spans - 1) * pw) / spans;
    const prof = us.map(u => [r3(u), r3(yAt(u))]);
    prof.push([r3(L), r3(base)]);
    for (let j = spans - 1; j >= 0; j--) {
      const ul = ab + j * (ow + pw), ur = ul + ow, mid = (ul + ur) / 2;
      const crown = Math.min(yAt(ul), yAt(mid), yAt(ur)) - B.crown, ar = Math.min(ow / 2, crown - base - 0.3);
      if (ow < 1.2 || ar < 0.4) continue;
      const spring = crown - ar, m = 10;
      prof.push([r3(ur), r3(base)], [r3(ur), r3(spring)]);
      for (let k = 1; k < m; k++) { const th = Math.PI * k / m; prof.push([r3(mid + ow / 2 * Math.cos(th)), r3(spring + ar * Math.sin(th))]); }
      prof.push([r3(ul), r3(spring)], [r3(ul), r3(base)]);
    }
    prof.push([0, r3(base)]);
    prism(prof, W, 0, B.body, 'bridge', { top: B.top });
    const pt = B.pthick;
    if (b.rails !== false) for (const s of [-1, 1]) {
      const lat = s * (W / 2 - pt / 2 + 0.04);                  // 4 cm proud of the body's side (never in its plane)
      prism(band(-0.06, B.rail, 0.04), pt, lat, B.parapet, 'parapet');
      prism(band(B.rail, B.rail + 0.12), pt + 0.14, lat, B.cap, 'parapet cap');
      railBoxes(lat, pt + 0.14, -0.06, B.rail + 0.12);
      if (b.lamps ?? B.lamps) for (const u of [0.37, L - 0.37]) {
        const y = yAt(u), nl = s * (W / 2 - 0.1);
        add({ s: 'box', m: B.cap[0], t: B.cap[1], w: 0.6, h: r3(B.rail + 0.55), d: 0.6, p: at(nl, y - 0.06 + (B.rail + 0.55) / 2, u), r: [0, r3(yaw), 0] }, 'newel');
        add({ s: 'box', m: 'iron', t: '#ffffff', w: 0.22, h: 0.06, d: 0.22, p: at(nl, y + B.rail + 0.52, u), r: [0, r3(yaw), 0] }, 'lantern');
        add({ s: 'box', m: 'glass', t: '#ffe2a0', w: 0.18, h: 0.3, d: 0.18, p: at(nl, y + B.rail + 0.7, u), r: [0, r3(yaw), 0] }, 'lantern glass');
        add({ s: 'cone', m: 'iron', t: '#ffffff', rb: 0.19, h: 0.18, n: 4, p: at(nl, y + B.rail + 0.94, u), r: [0, r3(yaw + Math.PI / 4), 0] }, 'lantern');
      }
    }
  } else {
    const th = B.thick;
    prism(band(-th, 0), W, 0, B.deck, 'bridge deck', { top: B.top, down: 'planks' });
    for (const s of [-1, 1]) prism(band(-th - B.stringer, -th + 0.02, 0.05), 0.26, s * (W / 2 - 0.35), B.beam, 'stringer');
    // trestle bents down to the water / ground: two posts, a cap beam, a brace when tall
    const nb = Math.max(1, Math.round(L / B.spacing));
    for (let i = 0; i <= nb; i++) {
      const u = Math.min(L - 0.3, Math.max(0.3, L * i / nb)), top = yAt(u) - th - B.stringer;
      if (top - base < 0.4) continue;
      for (const s of [-1, 1]) {
        add({ s: 'cyl', m: B.post[0], t: B.post[1], rt: 0.15, rb: 0.17, h: r3(top - base + 0.05), n: 8, p: at(s * (W / 2 - 0.35), (top + base) / 2 + 0.02, u) }, 'bridge post');
        boxes.push({ kind: 'bridge post', at: at(s * (W / 2 - 0.35), 0, u).filter((_, k) => k !== 1), w: 0.34, d: 0.34, yaw: r3(yaw), y0: r3(base), y1: r3(top), under: true });   // under the deck (js/bridges.js bodyMeets)
      }
      add({ s: 'box', m: B.beam[0], t: B.beam[1], w: r3(W + 0.2), h: 0.24, d: 0.28, p: at(0, top - 0.1, u), r: [0, r3(yaw), 0] }, 'cap beam');
      if (top - base > 1.6) {
        add(beam(at(-(W / 2 - 0.35), base + 0.35, u - 0.06), at(W / 2 - 0.35, top - 0.35, u - 0.06), 0.1, 0.12, B.beam[0], B.beam[1], 'brace'), 'brace');
        add(beam(at(W / 2 - 0.35, base + 0.35, u + 0.06), at(-(W / 2 - 0.35), top - 0.35, u + 0.06), 0.1, 0.12, B.beam[0], B.beam[1], 'brace'), 'brace');
      }
    }
    if (b.rails !== false) {
      const rp = Math.max(2, Math.round(L / B.railEvery));
      for (const s of [-1, 1]) {
        const lat = s * (W / 2 - 0.09), ph = B.rail + 0.2;
        for (let i = 0; i <= rp; i++) { const u = 0.1 + (L - 0.2) * i / rp; add({ s: 'box', m: B.post[0], t: B.post[1], w: 0.12, h: r3(ph), d: 0.12, p: at(lat, yAt(u) - 0.1 + ph / 2, u), r: [0, r3(yaw), 0] }, 'rail post'); }
        prism(band(B.rail - 0.06, B.rail + 0.06, 0.07), 0.1, lat, B.beam, 'rail');
        prism(band(B.rail * 0.5 - 0.04, B.rail * 0.5 + 0.04, 0.07), 0.07, lat, B.beam, 'rail');
        railBoxes(lat, 0.12, 0, B.rail + 0.1);
      }
    }
  }
  return { parts, boxes, deck: us.map(u => at(0, yAt(u), u)), width: W, length: r3(L), clear: bridgeGroundClear({ a: b.a, b: b.b, width: W, ya, yb }) };
}

/**
 * Where a game's GROUND must sit below a bridge deck (Oathwild report #178, 2026-11-29: "z fighting on this bridge in a
 * few rectangular patterns on the ground"). A road graded up to meet a bridge reaches the deck's height at its ends,
 * so the ground ran under the last metres of planks / paving in the SAME plane and flickered through them plank by
 * plank. Inside the deck rectangle grown by `margin` (use 1.45 × your ground cell for a triangle grid, so no ground
 * triangle that reaches under the deck keeps a corner at deck height) the ground must be at least `drop` below the
 * deck line; ground well above the deck outside the rectangle (a bank rising past the end) is left alone.
 *
 *   const c = bridgeGroundClear({ a, b, width, y }, { margin: 2.9 })    (or describeBridge(...).clear, margin 0)
 *   c.limit(x, z) → the highest the ground may be at (x, z), or null where the bridge does not care
 *   c.lower(x, z, groundY) → groundY, lowered when it is too close to the deck (what to write into a height grid)
 */
export const BRIDGE_GROUND_DROP = 0.15;
export function bridgeGroundClear({ a, b, width, y = 0, ya = y, yb = ya }, { margin = 0, drop = BRIDGE_GROUND_DROP, keepAbove = 0.05 } = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const half = width / 2;
  const local = (x, z) => { const rx = x - a[0], rz = z - a[1]; return [rx * ux + rz * uz, rx * uz - rz * ux]; };   // [along, across]
  const deckY = u => ya + (yb - ya) * Math.max(0, Math.min(1, u / L));
  function limit(x, z) {
    const [u, v] = local(x, z);
    if (u < -margin || u > L + margin || Math.abs(v) > half + margin) return null;
    return deckY(u) - drop;
  }
  function lower(x, z, g) {
    const lim = limit(x, z);
    if (lim == null || g <= lim) return g;
    const [u, v] = local(x, z), inside = u >= 0 && u <= L && Math.abs(v) <= half;
    if (!inside && g > deckY(u) + keepAbove) return g;                 // a bank well above the deck beside / past it: not in the deck's plane
    return lim;
  }
  return { a, b, width, drop, margin, limit, lower };
}

/**
 * Make a house record agree with its form: a one-storey type is one storey (and has no jetty); a door never sits in an
 * open bay (it moves to the first closed cell and its street spot moves with it). Returns a new record; a game's own
 * planner calls this after picking `type` / `kind` (Oathwild's js/world/town.js does).
 */
export function fitForm(h, S) {
  const typ = h.type ? S.types?.[h.type] : null, F = houseForm(h, S), out = { ...h };
  if (typ?.storeys && !h.kind) { out.storeys = typ.storeys; if (out.storeys < 2) out.jetty = false; }
  const wc = h.cells[0], bay = Math.min(wc, F.openFront || 0);
  if (bay && bay < wc && h.door && h.door.cell < bay) {
    const C = S.cell, W = h.w ?? wc * C, D = h.d ?? h.cells[1] * C, cell = bay, c = Math.cos(h.facing), s = Math.sin(h.facing);
    const lx = -W / 2 + C * (cell + 0.5), lz = -D / 2 - 1.1;
    out.door = { ...h.door, cell, at: [r3(h.at[0] + lx * c + lz * s), r3(h.at[1] - lx * s + lz * c)] };
  }
  return out;
}

/** A house record from the page's knobs (the same fields the town planner fills in). */
export function houseFromKnobs(k, S) {
  const C = S.cell, land = k.kind ? S.landmarks[k.kind] : null;
  const [wc, dc] = land ? land.cells : [k.wc, k.dc], storeys = land ? land.storeys : k.storeys;
  const W = wc * C, D = dc * C, at = k.at || [0, 0], facing = k.facing || 0;
  const doorCell = Math.min(wc - 1, k.doorCell ?? (wc <= 2 ? 0 : 1)), slope = k.slope || 0;
  const groundAt = (x, z) => { const c = Math.cos(facing), s = Math.sin(facing), lz = (x - at[0]) * s + (z - at[1]) * c; return lz * slope + (k.groundY || 0); };   // the ground climbs away from the street (+z)
  // the floor sits on the highest ground under the house, the plinth goes down to the lowest
  let lo = Infinity, hi = -Infinity;
  for (const [lx, lz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) { const c = Math.cos(facing), s = Math.sin(facing); const y = groundAt(at[0] + lx * c + lz * s, at[1] - lx * s + lz * c); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const dl = [-W / 2 + C * (doorCell + 0.5), -D / 2 - 1.1], c = Math.cos(facing), s = Math.sin(facing);
  return fitForm({
    id: k.id || 'page', at, w: W, d: D, facing, cells: [wc, dc], storeys, floorY: r3(hi + 0.12), baseY: r3(lo - 0.25),
    style: land ? (k.style && k.ownStyle ? k.style : land.style) : k.style, roof: k.roof ?? 0, roofKind: k.roofKind || undefined, plaster: k.plaster ?? 0,
    door: { cell: doorCell, at: [r3(at[0] + dl[0] * c + dl[1] * s), r3(at[1] - dl[0] * s + dl[1] * c)] },
    shop: !!k.shop || !!k.trade, trade: k.trade || undefined, jetty: !!k.jetty, chimney: k.chimney ?? land?.chimney ?? true, seed: k.seed >>> 0,
    kind: k.kind || undefined, type: (!k.kind && k.type) || undefined, culture: k.culture || undefined, stone: k.stone || undefined, roofShape: k.roofShape || undefined, _ground: groundAt,
  }, S);
}
/** The page's knobs that reproduce a plan house exactly (the same-house test round-trips every Larkford house). */
export function knobsFromHouse(h) {
  return { wc: h.cells[0], dc: h.cells[1], storeys: h.storeys, style: h.style, roof: h.roof, plaster: h.plaster, doorCell: h.door.cell, shop: h.shop, trade: h.trade, jetty: h.jetty, chimney: h.chimney, seed: h.seed, kind: h.kind, type: h.type, culture: h.culture, stone: h.stone, roofKind: h.roofKind, roofShape: h.roofShape, at: h.at, facing: h.facing, ...(h.kind && h.style ? { ownStyle: true } : {}) };
}

/**
 * What the game hands the kit for one planned house: the house record and its context as plain numbers (door-spot
 * ground height, its back yard). Saved as JSON this is a "house snapshot" — the review page opens one and draws
 * exactly the game's house (tests/same-house.test.mjs; tools/snap-town.mjs writes data/larkford.json).
 */
export function houseInput(h, { yards = [], heightAt = null, quality = 'medium' } = {}) {
  const y = yards.find(v => v.house === h.id);
  const house = { ...h }; delete house._ground;
  return {
    house,
    ctx: { quality, streetY: heightAt && h.door?.at ? r3(heightAt(h.door.at[0], h.door.at[1])) : r3(h.floorY - 0.12), yard: y ? { d: y.d, y: y.y } : null },
  };
}

/**
 * A BROKEN bridge (2026-12-01, Larkfield's river bridge before its project): b.broken = true (or the gap's share of the
 * span, default 0.34) — the same kind drawn as two stubs from each bank, the middle gone (rubble and a fallen beam in the
 * water under the gap), a plank barrier across each stub's open end. Returns describeBridge's shape + { broken: true,
 * open: false, gap: [[x, z], [x, z]] (the stub ends), decks: [stub deck lines] }; deck = the first stub's line. Draw the
 * whole bridge with the same b and no broken flag once it is mended.
 */
function brokenBridge(b, S) {
  const share = typeof b.broken === 'number' ? b.broken : 0.34;
  const [ax, az] = b.a, dx = b.b[0] - ax, dz = b.b[1] - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const ya = b.ya ?? b.y ?? 0, yb = b.yb ?? b.y ?? ya, hump = b.arch ?? S.bridges[b.kind === 'stone' ? 'stone' : 'wood']?.arch ?? 0;
  const yAt = u => ya + (yb - ya) * u / L + hump * Math.sin(Math.PI * u / L);
  const u0 = L * (1 - share) / 2, u1 = L - u0, at = u => [r3(ax + ux * u), r3(az + uz * u)];
  const { broken, arch, ...rest } = b;
  const A = describeBridge({ ...rest, a: b.a, b: at(u0), ya, yb: r3(yAt(u0)), arch: 0, spans: 1 }, S);
  const B2 = describeBridge({ ...rest, a: at(u1), b: b.b, ya: r3(yAt(u1)), yb, arch: 0, spans: 1 }, S);
  const W = b.width ?? A.width ?? 5, yaw = Math.atan2(dx, dz), base = b.base ?? Math.min(ya, yb) - 2.5, parts = [...A.parts, ...B2.parts], boxes = [...A.boxes, ...B2.boxes];
  const r = rngFor(Math.round(ax * 31 + az * 17) >>> 0, 'broken bridge');
  for (const [u, sgn] of [[u0, 1], [u1, -1]]) {               // a plank barrier across each open end
    const [x, z] = at(u - sgn * 0.6), y = yAt(u);
    parts.push({ s: 'box', m: 'paint', t: '#c83a2a', w: r3(W - 0.4), h: 0.2, d: 0.08, p: [x, r3(y + 0.95), z], r: [0, r3(yaw), 0], tag: 'bridge barrier' });
    parts.push({ s: 'box', m: 'paint', t: '#f0ece0', w: r3(W - 0.4), h: 0.2, d: 0.08, p: [x, r3(y + 0.55), z], r: [0, r3(yaw), 0], tag: 'bridge barrier' });
    for (const sx of [-1, 1]) parts.push({ s: 'box', m: 'timber', t: '#dcc4a8', w: 0.1, h: 1.1, d: 0.1, p: [r3(x + uz * sx * (W / 2 - 0.3)), r3(y + 0.55), r3(z - ux * sx * (W / 2 - 0.3))], tag: 'bridge barrier' });
    boxes.push({ kind: 'bridge barrier', at: [x, z], w: W, d: 0.3, yaw: r3(yaw), y0: r3(y), y1: r3(y + 1.1) });
  }
  for (let i = 0; i < 6; i++) {                              // rubble and a fallen beam in the water under the gap
    const u = u0 + (u1 - u0) * (0.15 + 0.7 * r()), off = (r() - 0.5) * W, [x, z] = at(u);
    parts.push({ s: 'blob', m: b.kind === 'stone' ? 'stone' : 'timber', t: '#c8c0b4', rad: r3(0.5 + r() * 0.4), p: [r3(x + uz * off), r3(base + 0.3), r3(z - ux * off)], tag: 'bridge rubble' });
  }
  const [mx, mz] = at(L / 2);
  parts.push({ s: 'box', m: 'timber', t: '#c8a888', w: 0.4, h: 0.4, d: r3((u1 - u0) * 0.8), p: [mx, r3(base + 0.6), mz], r: [0.25, r3(yaw + 0.3), 0], tag: 'bridge rubble' });
  return { ...A, parts, boxes, deck: A.deck, decks: [A.deck, B2.deck], length: L, broken: true, open: false, gap: [at(u0), at(u1)] };
}
