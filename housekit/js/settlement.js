// House Kit — settlement presets (2026-12-01). Pure (no three.js): a preset from data/settlements.json + a seed → a
// whole place a game can draw (hk.build description), collide with (boxes) and RUN: every building as a lot with its
// role, opening hours and staff, and typed, named ACTIVITY ANCHORS (where people do things: doors, counters, stalls,
// workyards, stables, benches, wells, pumps, docks, parking bays, field gates, patrol routes) a game schedules its
// townsfolk on. Codex backlog: "reusable market-town and frontier-outpost data with activity anchors for stalls,
// workyards, stables, and patrols"; owner's next game (a top-down farming game with townsfolk on daily schedules and
// cars / jeeps / trucks): "farming-village" and "farmstead".
//
//   import { planSettlement, checkSettlement, settlementList } from '<path>/housekit/js/settlement.js';
//   const P = planSettlement('farming-village', S, PRESETS, { seed: 3, groundAt })   // S = styles.json, PRESETS = settlements.json
//   P.desc       an hk.build() / describeLayout description (roads, drives, pads, houses, workyards, fields, props, walls)
//   P.layout     describeLayout(P.desc) (+ walls): houses, world parts, boxes, roads — what hk.build draws
//   P.lots       [{ id, label, role, house, at, facing, door, hours, staff, anchors: [ids] }]
//   P.anchors    [{ id, type, name, lot?, at:[x,z], facing, hours?, vehicle?, plot?, route?, elevated? }]
//   P.patrols    [{ id, name, pts, hours, elevated? }]   (also listed in anchors as type 'patrol')
//   P.vehicles   { sizes: { car: [long, wide] … }, ways: [{ id, kind: road|drive, pts, width, vehicle }] }
//   P.tier, P.tiers  the tier planned and the preset's top tier (H9: growing towns); P.sites [{ lot, label, house, opens }]
//                the next tier's buildings as building sites when opts.sites (their stage: js/frontier.js siteState +
//                build.js setSite; their colliders by stage: siteBoxes)
// GROWTH (H9, 2026-12-12, Farhaul): any row of a preset (road, pad, drive, lot, prop's knobs, anchor, patrol, market,
// workyard, farm, fence) may say `opens: n` — it is there from tier n (default 1). opts.tier (default the preset's
// defaultTier, else its top tier `tiers`) picks what stands; opts.sites adds the lots of tier + 1 as building sites and
// lays tier + 1's roads ("new streets are laid as the tier starts"). A road's `paved: n` paves it from tier n
// (preset.surfaces.paved, else .dirt).
// CULTURE (2026-12-28, Far Wilds C5): opts.culture (a styles.json cultures id) replaces the preset's culture for that plan
// (streets, markets, workyards, every house's roofs / plasters / shutters / deco / stone). A plan RESTYLES its lots when
// opts.culture is given or the preset says `cultureStyles: true`: a lot whose building names no style, no kind and no
// frontier building picks its style from the culture's `styles` weights (seeded by the lot's own seed: a tier never
// changes another lot's looks); a landmark (`kind`) keeps its own style unless the culture's `landmarkStyles` names one
// for that kind. With no opts.culture an older preset (no cultureStyles) plans exactly as before.
//   checkSettlement(P, S, PRESETS)  → { ok, issues: [...], reached, cells }   every anchor reachable on foot from a road
//                  and not inside a building; patrol routes walkable; vehicles fit their roads, drives and bays
// A 2D / top-down game uses the same numbers: building footprints are P.layout.boxes (kind 'house…'), roads are
// P.layout.roads.streets, drives / pads are P.desc.drives / pads, anchors are plain points.
import { describeLayout, toWorld, insideBox, boxesOverlap, planFarm } from './layout.js';
import { describeWalls } from './castle.js';
import { tradePropBoxes } from './trades.js';
import { pickWeighted, rngFor } from './describe.js';

const r3 = v => Math.round(v * 1000) / 1000;
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** a world facing that looks from a toward b (a house-style facing: looks along (−sin, −cos)) */
const lookAt = (a, b) => r3(Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])));
const wrapA = a => r3(Math.atan2(Math.sin(a), Math.cos(a)));

/** What each workyard / farm piece is for: [anchor type, name] — a planner puts a worker beside it. */
const PIECE_ANCHOR = {
  'forge-hearth': ['work', 'Forge'], anvil: ['work', 'Anvil'], 'quench-trough': null, 'chop-block': ['work', 'Chopping block'], 'meat-rack': ['work', 'Meat rack'],
  sawpit: ['work', 'Saw pit'], 'lumber-stack': ['work', 'Lumber stack'], 'potters-wheel': ['work', "Potter's wheel"], 'pottery-kiln': ['work', 'Kiln'],
  'tan-vats': ['work', 'Tanning vats'], 'hide-rack': ['work', 'Hide rack'], 'dye-vats': ['work', 'Dye vats'], 'cloth-lines': ['work', 'Cloth lines'],
  'bread-oven': ['work', 'Bread oven'], 'mash-tun': ['work', 'Mash tun'], 'charcoal-kiln': ['work', 'Charcoal kiln'],
  'trough-water': ['animals', 'Water trough'], 'trough-feed': ['animals', 'Feed trough'], 'hay-rack': ['animals', 'Hay rack'], 'hen-run': ['animals', 'Hen run'],
  pigsty: ['animals', 'Pig sty'], sheepfold: ['animals', 'Sheep fold'], 'well-sweep': ['water', 'Well'], 'veg-plot': ['work', 'Vegetable bed'], beehives: ['work', 'Beehives'],
};

/** The presets a file holds: [{ id, label, doc }]. */
export function settlementList(PRESETS) {
  return Object.entries(PRESETS.presets).filter(([k]) => !k.startsWith('_')).map(([id, p]) => ({ id, label: p.label, doc: p._doc || '' }));
}

/** Is a lot open at hour h (0-24) on day d ('mon'…)? hours = { open, close, days }; no hours = always. */
export function isOpen(hours, h, day = null) {
  if (!hours) return true;
  if (day && hours.days && !hours.days.includes(day)) return false;
  const { open = 0, close = 24 } = hours;
  return close > open ? h >= open && h < close : h >= open || h < close;
}

/**
 * Plan a preset. id = a preset id or a preset object; opts: seed, groundAt, quality, walls (false = leave them off).
 */
export function planSettlement(id, S, PRESETS, { seed = 1, groundAt = null, quality = 'medium', walls = true, tier = null, sites = false, culture = null } = {}) {
  const pre = typeof id === 'string' ? PRESETS.presets[id] : id;
  if (!pre) throw new Error(`housekit: no settlement preset "${id}" (data/settlements.json)`);
  const presetId = typeof id === 'string' ? id : pre.id || 'custom';
  const tiers = pre.tiers || 1, T = Math.max(1, Math.min(tiers, Math.round(tier ?? pre.defaultTier ?? tiers)));
  const opensOf = o => (Array.isArray(o) ? o[3]?.opens : o?.opens) ?? 1;
  const on = o => opensOf(o) <= T, next = o => !!sites && opensOf(o) === T + 1;
  const cultureId = culture || pre.culture || null, cul = cultureId ? S.cultures?.[cultureId] : null;
  if (culture && !cul) throw new Error(`housekit: no culture "${culture}" (styles.json cultures)`);
  const restyle = !!cul && (!!culture || pre.cultureStyles === true);
  const surf = r => r.paved ? (T >= r.paved ? pre.surfaces?.paved : pre.surfaces?.dirt) : r.surface;
  const desc = {
    seed, culture: cultureId, quality, bounds: pre.bounds,
    streets: (pre.roads || []).filter(r => on(r) || next(r)).map(r => ({ id: r.id, tier: r.tier, pts: r.pts, ...(surf(r) ? { surface: surf(r) } : {}), ...(r.width ? { width: r.width } : {}), ...(r.deadEnd ? { deadEnd: r.deadEnd } : {}), ...(r.market ? { market: true } : {}), ...(r.houses ? {} : { houses: false }) })),
    markets: (pre.markets || []).filter(on).map(({ label, hours, opens, ...m }) => m),
    drives: (pre.drives || []).filter(on).map(({ opens, ...d }) => ({ ...d })), pads: (pre.pads || []).filter(on).map(({ opens, ...p }) => ({ ...p })),
    houses: [], props: [], fences: (pre.fences || []).filter(on).map(({ opens, ...f }) => f),
    workyards: (pre.workyards || []).filter(on).map(({ id: _id, hours, label, opens, ...w }) => w),
    farms: (pre.farms || []).filter(on).map(({ id: _id, label, opens, ...f }) => f),
    ...(walls && pre.walls ? { walls: pre.walls } : {}),
  };
  const lotAnchors = [];                                 // [lot, anchor spec in world]
  const lots = [], siteList = [];
  (pre.lots || []).forEach((lot, i) => {
    if (!on(lot) && !next(lot)) return;
    const b = lot.building || {}, land = b.kind ? S.landmarks[b.kind] : null, fb = b.frontier ? S.frontier?.buildings?.[b.frontier] : null;
    const [wc, dc] = land ? land.cells : b.cells || fb?.cells || [3, 2], W = wc * S.cell, D = dc * S.cell, f = lot.facing || 0;
    // the lot's FRONT frame: x along the front from the middle, z from the front wall (negative = out of the door)
    const F = (x, z) => toWorld(lot.at, f, x, -D / 2 + z);
    // (the seed comes from the lot's place in the preset, so a tier never changes another lot's looks)
    const hseed = (seed * 7919 + i * 104729) >>> 0;
    // C5: the plan's culture picks a plain lot's style (from the lot's own seed) and a landmark's when it names one
    const own = restyle && !b.style && !b.frontier ? (b.kind ? cul.landmarkStyles?.[b.kind] : cul.styles ? pickWeighted(cul.styles, rngFor(hseed, 'lot-style')) : null) : null;
    desc.houses.push({ ...b, ...(own ? { style: own } : {}), at: lot.at, facing: f, id: lot.id, seed: hseed, ...(on(lot) ? {} : { site: true }) });
    if (!on(lot)) { siteList.push({ lot: lot.id, label: lot.label || lot.id, house: lot.id, opens: opensOf(lot) }); return; }
    for (const [kind, at, yaw = 0, extra] of lot.props || []) desc.props.push({ ...(extra || {}), kind, at: F(...at), facing: r3(f + yaw) });   // extra: a piece's own knobs (icon, goods, look…)
    for (const a of lot.anchors || []) {
      if (a.prop) desc.props.push({ kind: a.prop, at: F(...(a.propAt || a.at)), facing: r3(f + (a.propFacing || 0)) });
      lotAnchors.push([lot, { ...a, at: F(...a.at), facing: a.facing != null ? wrapA(f + a.facing) : wrapA(f + Math.PI) }]);
    }
    if (lot.recipe === 'home') homeRecipe(lot, W, D, F, f, desc, lotAnchors, pre);
    lots.push({ id: lot.id, label: lot.label || lot.id, role: lot.role || 'home', house: lot.id, at: lot.at, facing: f, hours: lot.hours || null, staff: lot.staff ?? (lot.role === 'home' ? 2 : 1), anchors: [] });
  });
  for (const row of pre.props || []) { if (!on(row)) continue; const [kind, at, facing = 0, extra] = row; const { opens, ...knobs } = extra || {}; desc.props.push({ ...knobs, kind, at, facing }); }

  // ---- lay it out (the same call hk.build makes), walls on top
  const L = describeLayout(desc, S, { groundAt, quality });
  if (desc.walls) {
    L.walls = describeWalls(desc, L, S, { groundAt, quality });
    for (const w of L.walls) { L.houses.push(...w.houses); L.world.push(...w.parts); L.boxes.push(...w.boxes); }
  } else L.walls = [];

  // ---- anchors
  const anchors = [], used = new Set();
  const add = (a, lot = null) => {
    let id = (lot ? lot.id + '.' : '') + slug(a.name);
    for (let n = 2; used.has(id); n++) id = (lot ? lot.id + '.' : '') + slug(a.name) + '-' + n;
    used.add(id);
    const out = { id, type: a.type, name: a.name, ...(lot ? { lot: lot.id } : {}), at: a.at.map(r3), facing: r3(a.facing ?? 0) };
    const hours = a.hours || lot?.hours; if (hours) out.hours = hours;
    for (const k of ['vehicle', 'plot', 'route', 'elevated', 'slots']) if (a[k] != null) out[k] = a[k];
    anchors.push(out);
    if (lot) lots.find(l => l.id === lot.id)?.anchors.push(id);
    return out;
  };
  const lotOf = id => (pre.lots || []).find(l => l.id === id) || null;
  // every building's door: a lot's (home → 'home'), a workyard's, a street house's, a market shop's
  const yardMeta = (pre.workyards || []).filter(on);
  for (const h of L.houses) {
    const H = h.house; if (!H.door?.at || H.site) continue;
    const lot = lotOf(H.id);
    const yi = /^yard(\d+)/.exec(H.id), yard = yi ? yardMeta[+yi[1] - 1] : null;
    const trade = h.look?.trade ? S.trades[h.look.trade]?.label : null;
    const role = lot ? lot.role || 'home' : yard ? 'trade' : trade ? 'shop' : H.kind ? 'civic' : 'home';
    const name = lot ? `${lot.label} door` : yard ? `${yard.label || S.industry[yard.kind]?.label || 'Workyard'} door` : trade ? `${trade} door` : H.kind ? `${S.landmarks[H.kind]?.label || H.kind} door` : `House ${H.id} door`;
    const a = { type: role === 'home' ? 'home' : 'door', name, at: H.door.at, facing: wrapA(H.facing + Math.PI), hours: lot?.hours || yard?.hours };
    if (lot) add(a, lot); else {
      const o = add(a); o.house = H.id;
      if (!lot && !yard) lots.push({ id: H.id, label: trade || (H.kind ? S.landmarks[H.kind]?.label : 'House'), role, house: H.id, at: H.at, facing: H.facing, hours: null, staff: role === 'home' ? 2 : 1, anchors: [o.id], auto: true });
    }
  }
  for (const [lot, a] of lotAnchors) add(a, lot);
  // markets: a trader behind each stall, a water spot at a well, people meet round the centre piece
  (L.markets || []).forEach((m, i) => {
    const meta = (pre.markets || []).filter(on)[i] || {}, hours = meta.hours || null, label = meta.label || 'Market';
    m.stallList.forEach((st, k) => add({ type: 'stall', name: `${label} stall ${k + 1}`, at: st.behind, facing: lookAt(st.behind, st.at), hours }));
    if (m.centre === 'well' || m.centre === 'fountain') {
      const c = m.centreAt, R = m.centre === 'well' ? 1.9 : 3.8, dir = [Math.sin(m.yaw), Math.cos(m.yaw)];
      const at = [c[0] - dir[0] * R, c[1] - dir[1] * R];
      add({ type: 'water', name: `${label} ${m.centre}`, at, facing: lookAt(at, c) });
    }
  });
  // workyards: a worker beside each piece that is worked (anvil, saw pit, trough …), the yard's own hours
  (L.workyards || []).forEach((w, i) => {
    const meta = yardMeta[i] || {}, lot = { id: meta.id || 'yard' + (i + 1) };
    lots.push({ id: lot.id, label: meta.label || w.label, role: 'trade', house: L.houses.find(h => h.house.id === 'yard' + (i + 1))?.house.id || null, at: w.at, facing: w.facing, hours: meta.hours || null, staff: meta.staff ?? 1, anchors: [] });
    const Sx = S.industry[w.id];
    for (const [kind, at, yaw = 0] of Sx.props || []) {
      const what = PIECE_ANCHOR[kind]; if (!what) continue;
      const pAt = toWorld(w.at, w.facing, at[0], at[1]), spot = beside({ kind, at: pAt, facing: r3(w.facing + yaw) }, L.boxes);
      if (spot) add({ type: what[0], name: `${what[1]}`, at: spot, facing: lookAt(spot, pAt), hours: meta.hours }, lot);
    }
    if (w.id === 'stableyard') {
      const st = L.houses.find(h => h.house.id === 'yard' + (i + 1));
      if (st) add({ type: 'stable', name: 'Stable stalls', at: toWorld(st.house.at, st.house.facing, -st.house.w / 2 + 3, -st.house.d / 2 - 1.2), facing: wrapA(st.house.facing + Math.PI), hours: meta.hours }, lot);
    }
  });
  // fields: the gate (a worker walks in there) and the open plot behind it
  (pre.farms || []).filter(on).forEach((fm, i) => {
    const Fp = planFarm({ ...fm, yaw: fm.yaw || 0 }, { roads: L.roads.streets.map(s => ({ pts: s.pts, width: s.width })), store: null }, S);
    if (!Fp.gate) return;
    const g = Fp.gate, out = [g.at[0] - Math.sin(g.facing) * 1.6, g.at[1] - Math.cos(g.facing) * 1.6];
    add({ type: 'field', name: `${fm.label || 'Field ' + (i + 1)} gate`, at: out, facing: wrapA(g.facing + Math.PI), plot: { at: fm.at, size: fm.size, yaw: fm.yaw || 0 } });
  });
  for (const a of pre.anchors || []) if (on(a)) { const { opens, ...rest } = a; add({ ...rest, facing: a.facing ?? 0 }); }
  // walls: a watch post inside every gate, the wall walk as a patrol (elevated: up the steps)
  const patrols = [];
  L.walls.forEach((w, wi) => {
    (w.gates || []).forEach((g, gi) => { const p = g.inner || g.centre || g.at; if (p) add({ type: 'watch', name: `Gate ${gi + 1} watch`, at: p, facing: g.facing != null ? wrapA(g.facing) : 0 }); });
    if (w.walkTop?.length) {
      const pts = [];
      for (const p of (Array.isArray(w.walkTop[0]?.[0]) ? w.walkTop.flat() : w.walkTop)) { const q = [r3(p[0]), r3(p[p.length - 1])], l = pts[pts.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.05) pts.push(q); }
      if (pts.length > 1) patrols.push({ name: `Wall walk${L.walls.length > 1 ? ' ' + (wi + 1) : ''}`, pts, hours: { open: 0, close: 24 }, elevated: true });
    }
  });
  for (const p of pre.patrols || []) if (on(p)) { const { opens, ...rest } = p; patrols.push(rest); }
  patrols.forEach(p => { const a = add({ type: 'patrol', name: p.name, at: p.pts[0], facing: lookAt(p.pts[0], p.pts[1] || p.pts[0]), hours: p.hours, route: p.pts, ...(p.elevated ? { elevated: true } : {}) }); p.id = a.id; });

  // ---- vehicles: every road / drive with the biggest vehicle it must take
  const sizes = Object.fromEntries(Object.entries(PRESETS.vehicles).filter(([k]) => !k.startsWith('_')));
  const ways = [];
  for (const r of pre.roads || []) if (r.vehicles && (on(r) || next(r))) { const st = L.roads.streets.find(s => s.id === r.id); if (st) ways.push({ id: r.id, kind: 'road', pts: st.pts, width: st.width, vehicle: r.vehicles, twoWay: st.width >= 2 * sizes[r.vehicles][1] + 1.0 }); }
  for (const d of desc.drives) if (d.vehicle) ways.push({ id: d.id, kind: 'drive', pts: d.pts, width: d.width ?? 3.4, vehicle: d.vehicle });
  return {
    id: presetId, label: pre.label, seed, culture: cultureId, bounds: pre.bounds, desc, layout: L, lots, anchors, patrols, tier: T, tiers, sites: siteList,
    vehicles: { sizes, list: pre.vehicles || [], ways },
    stats: { buildings: L.houses.length, lots: lots.length, anchors: anchors.length, boxes: L.boxes.length, types: anchors.reduce((o, a) => (o[a.type] = (o[a.type] || 0) + 1, o), {}) },
  };
}

/** A home lot: a picket front fence with a gap at the door, a garden, a driveway on one side to a parking bay, a mailbox at the road. */
function homeRecipe(lot, W, D, F, f, desc, out, pre) {
  const front = lot.front ?? 5, ds = lot.driveSide ?? 1, zr = -front;         // the road edge, in the front frame
  const doorCell = lot.building?.door ?? (W / 3 <= 2 ? 0 : 1), dx = -W / 2 + 3 * (doorCell + 0.5);
  const fz = zr + 0.4, x0 = -ds * (W / 2 + 1.2), x1 = ds * (W / 2 + 0.3);
  // the front fence in two runs either side of the gate (1.4 m) on the door's path, the side fence away from the drive
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
  if (dx - 0.7 - lo > 0.4) desc.fences.push({ a: F(lo, fz), b: F(dx - 0.7, fz), kind: lot.fence || 'picket' });
  if (hi - (dx + 0.7) > 0.4) desc.fences.push({ a: F(dx + 0.7, fz), b: F(hi, fz), kind: lot.fence || 'picket' });
  desc.fences.push({ a: F(x0, fz), b: F(x0, D - 0.3), kind: lot.fence || 'picket' });
  desc.drives.push({ id: lot.id + '-path', pts: [F(dx, zr + 0.1), F(dx, -0.2)], width: 1.2, surface: 'flagstone' });
  const xd = ds * (W / 2 + 2.2);
  desc.drives.push({ id: lot.id + '-drive', pts: [F(xd, zr - 0.6), F(xd, D - 0.5)], width: 3.4, surface: lot.driveSurface || 'gravel', vehicle: lot.vehicle || 'pickup' });
  desc.props.push({ kind: 'mailbox', at: F(ds * (W / 2 + 4.4), zr + 0.5), facing: r3(f) });
  desc.props.push({ kind: 'garden', at: F(-ds * (W / 4 + 0.6), zr + 2.4), facing: r3(f) });
  const add = a => out.push([lot, a]);
  add({ type: 'parking', name: 'Driveway', at: F(xd, D - 3.2), facing: wrapA(f + Math.PI), vehicle: lot.vehicle || 'pickup' });
  add({ type: 'mail', name: 'Mailbox', at: F(ds * (W / 2 + 4.4), zr - 0.5), facing: wrapA(f + Math.PI) });
  add({ type: 'work', name: 'Front garden', at: F(-ds * (W / 4 + 0.6), zr + 1.2), facing: wrapA(f + Math.PI) });
}

/** A free spot beside a placed piece (in front first, then the sides, then behind): clear of every box by a person's width. */
function beside(p, boxes) {
  const tb = tradePropBoxes(p, 0) || [{ at: p.at, w: 1, d: 1, yaw: p.facing || 0 }];
  // the piece's own half sizes along its axes (from its colliders)
  const c = Math.cos(p.facing || 0), s = Math.sin(p.facing || 0);
  let hx = 0.5, hz = 0.5;
  for (const b of tb) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const bc = Math.cos(b.yaw), bs = Math.sin(b.yaw), lx = sx * b.w / 2, lz = sz * b.d / 2;
    const x = b.at[0] + lx * bc + lz * bs - p.at[0], z = b.at[1] - lx * bs + lz * bc - p.at[1];
    hx = Math.max(hx, Math.abs(x * c - z * s)); hz = Math.max(hz, Math.abs(x * s + z * c));
  }
  for (const [lx, lz] of [[0, -(hz + 0.7)], [hx + 0.7, 0], [-(hx + 0.7), 0], [0, hz + 0.7]]) {
    const at = toWorld(p.at, p.facing || 0, lx, lz);
    if (!boxes.some(b => insideBox({ ...b, w: b.w + 0.7, d: b.d + 0.7 }, at[0], at[1]))) return at;
  }
  return null;
}

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Lots + anchors for a town that is NOT a preset (K5 Schedule Kit, 2026-12-04): any hk.build() description — Splat
 * Town, a game's own streets. Every building's door (its role, label, hours and staff from settlements.json fromBuild:
 * landmark kind → trade (a shop) → a home), the market squares' stalls and well / fountain, and the props people use
 * (a stall's trader spot behind it, a bench, a well or fountain to meet round, a notice board…).
 *   const P = settlementFromBuild(desc, built, PRESETS, { id, label, bounds, patrols })
 *   built = hk.build(desc) (or describeLayout(desc, S)) — plus circles: [{ x, z, r }] for round colliders (a well, a fountain); returns the same shape as planSettlement (lots, anchors,
 *   patrols, bounds, desc, layout: { boxes, roads, houses }) so a schedule planner reads both alike.
 */
export function settlementFromBuild(desc, built, PRESETS, { id = 'town', label = 'Town', bounds = null, patrols = [] } = {}) {
  const FB = PRESETS.fromBuild, anchors = [], lots = [], used = new Set();
  const boxes = (built.boxes || []).filter(b => (b.y0 ?? 0) < 2.2);
  const add = (a, lot = null) => {
    let aid = (lot ? lot.id + '.' : '') + slug(a.name);
    for (let n = 2; used.has(aid); n++) aid = (lot ? lot.id + '.' : '') + slug(a.name) + '-' + n;
    used.add(aid);
    const out = { id: aid, type: a.type, name: a.name, ...(lot ? { lot: lot.id } : {}), at: a.at.map(r3), facing: r3(a.facing ?? 0) };
    const hours = a.hours || lot?.hours; if (hours) out.hours = hours;
    anchors.push(out); if (lot) lot.anchors.push(aid);
    return out;
  };
  // buildings: hk.build() gives { id, at, facing, door: [x, z], shop, kind }; describeLayout gives { house, look }
  // (a game's own records work too when they carry id, at, facing, door ([x, z] or { at }), shop (a trade or true), kind, name)
  const houses = (built.houses || []).map(h => (h.house ? { id: h.house.id, at: h.house.at, facing: h.house.facing, door: h.house.door?.at, shop: h.look?.trade, kind: h.house.kind || null }
    : { ...h, door: Array.isArray(h.door) ? h.door : h.door?.at }));
  const tradeLabel = t => typeof t === 'string' ? t[0].toUpperCase() + t.slice(1).replace(/-/g, ' ') : 'Shop';
  for (const h of houses) {
    if (!h.door) continue;
    const K = h.kind && h.kind in FB.kinds ? FB.kinds[h.kind] : undefined;
    if (K === null) continue;                                              // a shed, a hay store: nobody's place
    const def = K || (h.shop ? FB.shop : FB.home);
    const lab = h.name || K?.label || (h.shop ? tradeLabel(h.shop) : `House ${h.id}`);
    const lot = { id: h.id, label: lab, role: def.role, kind: h.kind || null, trade: h.shop || null, house: h.id, at: h.at, facing: h.facing, hours: def.hours || null, staff: def.staff ?? 1, anchors: [] };
    lots.push(lot);
    add({ type: def.role === 'home' ? 'home' : 'door', name: `${lab} door`, at: h.door, facing: wrapA(h.facing + Math.PI) }, lot);
  }
  // market squares (planMarket): a trader behind each stall, the well / fountain to meet round
  (built.markets || []).forEach(m => {
    const hours = FB.market.hours, ml = FB.market.label;
    (m.stallList || []).forEach((st, k) => add({ type: 'stall', name: `${ml} stall ${k + 1}`, at: st.behind, facing: lookAt(st.behind, st.at), hours }));
    if (m.centre === 'well' || m.centre === 'fountain') {
      const c = m.centreAt, R = m.centre === 'well' ? 1.9 : 3.8, dir = [Math.sin(m.yaw), Math.cos(m.yaw)];
      const at = [c[0] - dir[0] * R, c[1] - dir[1] * R];
      add({ type: 'water', name: `${ml} ${m.centre}`, at, facing: lookAt(at, c) });
      const at2 = [c[0] + dir[0] * R, c[1] + dir[1] * R];
      add({ type: 'chat', name: `By the ${m.centre}`, at: at2, facing: lookAt(at2, c) });
    }
  });
  // props: the spot a person uses (behind a stall, in front of a bench, round a well)
  const circles = built.circles || [];
  const clear = (x, z) => !boxes.some(b => insideBox({ ...b, w: b.w + 0.7, d: b.d + 0.7 }, x, z)) && !circles.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 0.4);
  const stallsAt = anchors.filter(a => a.type === 'stall').map(a => a.at);
  for (const p of desc.props || []) {
    const type = FB.props[p.kind]; if (!type) continue;
    if (type === 'stall' && stallsAt.some(q => Math.hypot(q[0] - p.at[0], q[1] - p.at[1]) < 2.5)) continue;   // a market's stall: already has its trader spot
    const f = p.facing || 0, name = type === 'stall' ? 'Stall' : type === 'sit' ? 'Bench' : type === 'water' ? (p.kind === 'fountain' ? 'Fountain' : 'Well') : p.kind.replace(/-/g, ' ');
    // a ring of tries: the preferred side first (behind a stall, in front of anything else), further out each round
    const prefer = type === 'stall' ? 1 : -1;
    let spot = null;
    for (const dist of [0.9, 1.3, 1.8, 2.4, 3.2, 4.2, 5.4]) {
      for (const [lx, lz] of [[0, prefer * dist], [dist, 0], [-dist, 0], [0, -prefer * dist]]) { const at = toWorld(p.at, f, lx, lz); if (clear(at[0], at[1])) { spot = at; break; } }
      if (spot) break;
    }
    if (!spot) continue;
    const a = add({ type, name, at: spot, facing: type === 'stall' ? lookAt(spot, p.at) : type === 'sit' ? wrapA(f) : lookAt(spot, p.at), hours: type === 'stall' ? FB.market.hours : null });
    if (type === 'water') { const opp = toWorld(p.at, f, 0, -(Math.hypot(spot[0] - p.at[0], spot[1] - p.at[1]) + 0.4)); if (clear(opp[0], opp[1])) add({ type: 'chat', name: `By the ${name.toLowerCase()}`, at: opp, facing: lookAt(opp, p.at) }); }
  }
  const pats = patrols.map(p => ({ ...p }));
  pats.forEach(p => { const a = add({ type: 'patrol', name: p.name, at: p.pts[0], facing: lookAt(p.pts[0], p.pts[1] || p.pts[0]), hours: p.hours }); a.route = p.pts; p.id = a.id; });
  const roads = built.roads?.streets ? built.roads : { streets: [] };
  return {
    id, label, seed: desc.seed ?? 1, bounds: bounds || roads.bounds || null, desc: { ...desc, drives: desc.drives || [], pads: desc.pads || [] },
    layout: { boxes: built.boxes || [], roads, houses: built.houses || [] }, lots, anchors, patrols: pats,
    stats: { lots: lots.length, anchors: anchors.length, types: anchors.reduce((o, a) => (o[a.type] = (o[a.type] || 0) + 1, o), {}) },
  };
}

/**
 * The checks a game can run on a plan (tests/settlement.test.mjs runs them on every preset × seeds):
 *  - every anchor stands clear of every collider (a person's 0.3 m) and never inside a building;
 *  - every anchor is reachable on foot from the roads (a 0.5 m walk grid, colliders grown by a person's 0.3 m);
 *  - every patrol route is walkable along its whole line (not the elevated wall walk);
 *  - every road / drive with a vehicle: wide enough (two lanes on a two-way road), and that vehicle's footprint swept
 *    along it (in each lane of a two-way road) touches no collider;
 *  - every parking / fuel / deliver bay: its vehicle stands there clear of colliders, on paving joined to a road.
 */
export function checkSettlement(P, S, { step = 0.5 } = {}) {
  const L = P.layout, boxes = L.boxes.filter(b => (b.y0 ?? 0) < 2.2), issues = [];
  const [x0, z0, x1, z1] = P.bounds, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const blocked = new Uint8Array(nx * nz), reach = new Uint8Array(nx * nz);
  const cell = (x, z) => { const i = Math.floor((x - x0) / step), k = Math.floor((z - z0) / step); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i; };
  const R = 0.3;
  for (const b of boxes) {
    const ext = Math.hypot(b.w, b.d) / 2 + R + step;
    for (let x = b.at[0] - ext; x <= b.at[0] + ext; x += step) for (let z = b.at[1] - ext; z <= b.at[1] + ext; z += step) {
      const c = cell(x, z); if (c < 0) continue;
      const cx = x0 + (c % nx + 0.5) * step, cz = z0 + (Math.floor(c / nx) + 0.5) * step;
      if (insideBox({ ...b, w: b.w + 2 * R, d: b.d + 2 * R }, cx, cz)) blocked[c] = 1;
    }
  }
  // seeds: along every road's centre line
  const queue = [];
  for (const st of L.roads.streets) for (let k = 0; k < st.pts.length - 1; k++) {
    const a = st.pts[k], b = st.pts[k + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let i = 0; i <= n; i++) { const c = cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (c >= 0 && !blocked[c] && !reach[c]) { reach[c] = 1; queue.push(c); } }
  }
  while (queue.length) {
    const c = queue.pop(), i = c % nx, k = (c - i) / nx;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue; const q = kk * nx + ii; if (!blocked[q] && !reach[q]) { reach[q] = 1; queue.push(q); } }
  }
  const reached = (x, z) => { const c = cell(x, z); if (c < 0) return false; if (reach[c]) return true; const i = c % nx, k = (c - i) / nx; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, kk = k + dk; if (ii >= 0 && kk >= 0 && ii < nx && kk < nz && reach[kk * nx + ii]) return true; } return false; };
  const houseBoxes = boxes.filter(b => /^house|^post$|^mill/.test(b.kind));
  for (const a of P.anchors) {
    if (a.elevated) continue;
    const [x, z] = a.at;
    const inHouse = houseBoxes.find(b => insideBox(b, x, z));
    if (inHouse) { issues.push({ what: 'anchor inside a building', anchor: a.id, in: inHouse.id || inHouse.kind }); continue; }
    if (!a.vehicle) { const hit = boxes.find(b => insideBox({ ...b, w: b.w + 2 * R - 0.05, d: b.d + 2 * R - 0.05 }, x, z)); if (hit) { issues.push({ what: 'anchor in something', anchor: a.id, in: hit.kind + (hit.id ? ' ' + hit.id : '') }); continue; } }
    if (!reached(x, z) && !a.vehicle) issues.push({ what: 'anchor not reachable from a road', anchor: a.id, at: a.at });
  }
  for (const p of P.patrols) {
    if (p.elevated) continue;
    for (let k = 0; k < p.pts.length - 1; k++) {
      const a = p.pts[k], b = p.pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (!reached(x, z)) { issues.push({ what: 'patrol blocked', patrol: p.id, at: [r3(x), r3(z)] }); i = n; k = p.pts.length; } }
    }
  }
  // vehicles
  const V = P.vehicles.sizes, solid = boxes.filter(b => !/^(lantern)$/.test(b.kind));
  const vbox = (at, yaw, v, pad = 0.15) => ({ at, w: V[v][1] + 2 * pad, d: V[v][0] + 2 * pad, yaw });
  const hitAt = vb => solid.find(b => boxesOverlap(vb, b, 0));
  for (const w of P.vehicles.ways) {
    const [lv, wv] = V[w.vehicle];
    const need = w.twoWay ? 2 * wv + 1.0 : wv + 0.8;
    if (w.width < need) issues.push({ what: 'too narrow', way: w.id, vehicle: w.vehicle, width: w.width, need: r3(need) });
    const offs = w.twoWay ? [-w.width / 4, w.width / 4] : [0];
    for (let k = 0; k < w.pts.length - 1; k++) {
      const a = w.pts[k], b = w.pts[k + 1], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L2, (b[1] - a[1]) / L2], yaw = Math.atan2(u[0], u[1]);
      for (let t = lv / 2; t <= L2 - lv / 2 + 1e-6; t += 1) for (const o of offs) {
        const at = [a[0] + u[0] * t - u[1] * o, a[1] + u[1] * t + u[0] * o], hit = hitAt(vbox(at, yaw, w.vehicle));
        if (hit) { issues.push({ what: 'vehicle hits something', way: w.id, vehicle: w.vehicle, at: at.map(r3), hit: hit.kind + (hit.id ? ' ' + hit.id : '') }); t = Infinity; break; }
      }
    }
  }
  const paved = [...P.desc.pads.map(p => ({ at: p.at, w: p.size[0], d: p.size[1], yaw: p.yaw || 0 })),
    ...P.desc.drives.flatMap(d => d.pts.slice(1).map((q, k) => { const p = d.pts[k]; return { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w: d.width ?? 3.4, d: Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.6, yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) }; })),
    ...L.roads.streets.flatMap(st => st.pts.slice(1).map((q, k) => { const p = st.pts[k]; return { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w: st.width, d: Math.hypot(q[0] - p[0], q[1] - p[1]), yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) }; }))];
  for (const a of P.anchors) if (a.vehicle) {
    if (!V[a.vehicle]) { issues.push({ what: 'unknown vehicle', anchor: a.id, vehicle: a.vehicle }); continue; }
    const hit = hitAt(vbox(a.at, a.facing, a.vehicle, 0.1));
    if (hit) issues.push({ what: 'vehicle bay blocked', anchor: a.id, vehicle: a.vehicle, hit: hit.kind + (hit.id ? ' ' + hit.id : '') });
    if (!paved.some(p => insideBox(p, a.at[0], a.at[1]))) issues.push({ what: 'vehicle bay off the paving', anchor: a.id });
  }
  let n = 0; for (let i = 0; i < reach.length; i++) n += reach[i];
  return { ok: !issues.length, issues, reached: n, cells: nx * nz };
}

export { DAYS };
