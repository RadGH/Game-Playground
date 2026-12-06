// Oathwild — the town planner (town round 2026-11-25; owner: "not just tiny houses plopped onto a flat area … more
// detailed terrain and realistic paths and alley ways … crowded"). Pure: no DOM, no three.js, no files. The server
// (colliders) and the browser (everything drawn, villagers) call it with the same terrain + data, so they agree.
//
//   const P = planTowns(T, towns, { placements, npcs, kit })    towns = data/towns.json, kit = housekit/data/styles.json
//
// House Kit (owner 2026-11-29: every building piece lives in the kit, the game passes data): each town names a kit
// `culture` (its styles, fences and yard clutter unless the town gives its own, plus the culture's colours and
// decorations), about `oneStorey` of its houses are a kit one-storey type (cottage / workshop / long house), and every
// hand-placed building with `kit` in data/placements.json (inn, smithy, tower, chapel, stable, lodges…) becomes a kit
// house at its spot and turn: drawn by the kit, solid by the kit's own boxes (houseBoxes), planned round like a house.
//   P.houses    [{ id, town, at:[x,z], w, d, facing, cells:[wc,dc], storeys, floorY, baseY, style, roof, plaster,
//                 door:{ cell, at:[x,z] }, shop, jetty, chimney, street }]       w along the street, d away from it
//   P.yards     [{ at, w, d, facing, house, edge }]       a back yard behind a house (fenced, some clutter)
//   P.fences    [{ a:[x,z], b:[x,z], kind, y }]           yard edges (with a gate gap)
//   P.walls     [{ a, b, y0, y1 }]                        terrace walls where a level pad stands over the ground
//   P.props     [{ kind, at, facing, y, scale? }]         lamps, stalls, fountain, barrels, crates, carts, benches…
//   P.boxes     [{ x, z, hw, hd, facing }]                solid oriented boxes for js/game/ground.js (houses, stalls)
//   P.circles   [{ x, z, r }]                             solid round things (fountain, wells)
//   P.trees     [{ art, x, z, y, rot, scale, r, h, crown }]  big trees in open ground between houses (scatter.js format;
//                                                        the crown clears every roof; the trunk is solid)
//   P.shrubs    [{ art, x, z, y, rot, h }]                flowering bushes in back yards (drawn with the understory, walk-through)
//   P.spots     { npcId: { at:[x,z], face } }             where a townsperson stands to work (stall, anvil, door)
//   P.graph     { nodes:[{x,z}], edges:[[a,b,len]] }       the street network the villagers walk
//   P.villagers [{ id, town, look, route:[{x,z,wait,act}] }] each walks its loop for ever (villagers.js, world clock)
//
// The rule that keeps it honest (lessons rule 25): a house is a rectangle tested against EVERY street corridor, pad,
// placed thing, NPC spot and other house before it is kept, along its whole footprint — never by its centre.

import { TREE_SPECIES } from './scatter.js';
import { houseRecord, houseBoxes, oneStoreyType, planFarm, planStreet, planMarket, colliderOf, fenceBox } from '../../../../housekit/js/layout.js';
import { describeCastle, insidePoly } from '../../../../housekit/js/castle.js';
import { fitForm } from '../../../../housekit/js/describe.js';

export const CELL = 3;                  // one kit cell (a Kenney Fantasy Town piece) in metres; one storey is one cell tall

function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickW = (r, table) => { const tot = table.reduce((s, [, w]) => s + w, 0); let x = r() * tot; for (const [v, w] of table) { if ((x -= w) <= 0) return v; } return table[table.length - 1][0]; };
const r2 = v => Math.round(v * 100) / 100;

/** Point along a dense road line at arc length s (clamped): { x, z, tx, tz } (unit tangent). */
function along(pts, s) {
  if (s <= 0) { const a = pts[0], b = pts[1]; const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: a.x, z: a.z, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L }; }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (b.s >= s) { const t = (s - a.s) / ((b.s - a.s) || 1); const L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L }; }
  }
  const a = pts[pts.length - 2], b = pts[pts.length - 1]; const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: b.x, z: b.z, tx: (b.x - a.x) / L, tz: (b.z - a.z) / L };
}
const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / L2)); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); };

/** An oriented box: centre, half sizes along its own x (hw) and z (hd), turned `facing` (three.js rotation.y). */
export function boxCorners(b, grow = 0) {
  const c = Math.cos(b.facing), s = Math.sin(b.facing), hw = b.hw + grow, hd = b.hd + grow;
  // local (lx, lz) → world: rotation.y by f maps local x to (cos f, -sin f) and local z to (sin f, cos f)
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c]);
}
/** World point → the box's own frame. */
export function toLocal(b, x, z) { const c = Math.cos(b.facing), s = Math.sin(b.facing), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; }
/** Separating-axis test for two oriented boxes (shrunk by `slack` so terraced neighbours may touch). */
export function boxesOverlap(a, b, slack = 0.05) {
  const A = boxCorners(a, -slack), B = boxCorners(b, -slack);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const p = P[i], q = P[(i + 1) % 4], nx = -(q[1] - p[1]), nz = q[0] - p[0];
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
    for (const v of A) { const d = v[0] * nx + v[1] * nz; amin = Math.min(amin, d); amax = Math.max(amax, d); }
    for (const v of B) { const d = v[0] * nx + v[1] * nz; bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
    if (amax <= bmin || bmax <= amin) return false;
  }
  return true;
}
/** Sample points over a box (edges + inside, about every `step` m). */
function boxSamples(b, step = 1, grow = 0) {
  const out = [], nx = Math.max(1, Math.ceil((b.hw + grow) * 2 / step)), nz = Math.max(1, Math.ceil((b.hd + grow) * 2 / step));
  const c = Math.cos(b.facing), s = Math.sin(b.facing);
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    const lx = -(b.hw + grow) + (2 * (b.hw + grow)) * i / nx, lz = -(b.hd + grow) + (2 * (b.hd + grow)) * k / nz;
    out.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]);
  }
  return out;
}

const DEFAULTS = {
  // house sizes in kit cells (weighted tables), the steepest plot a plinth may take, and `core` = the share of the
  // radius where houses stand in terraces (beyond it detached). Front yards, alleys, gaps between detached houses and
  // back yards are the House Kit's (housekit/data/styles.json streetPlan + the town's culture) — 2026-11-30.
  plinthMax: 2.6,
  widths: [[2, 5], [3, 3], [4, 1]], depths: [[2, 3], [3, 2]], storeys: [[1, 1], [2, 5], [3, 2]], core: 0.45, yard: [3, 5],
};

export function planTowns(T, towns = {}, { placements = null, npcs = null, kit = null, castle = null } = {}) {
  const out = { houses: [], yards: [], fences: [], walls: [], props: [], boxes: [], circles: [], trees: [], shrubs: [], world: [], markets: [], townWalls: [], spots: {}, graph: { nodes: [], edges: [] }, villagers: [], trace: globalThis.__townTrace ? {} : null };
  // the hand-placed kit buildings first (every town plans round them); each belongs to the town it stands in, if any
  const landmarks = kit ? kitBuildings(T, placements, kit, towns) : [];
  for (const L of landmarks) { out.houses.push(L.house); for (const b of L.boxes) out.boxes.push(b); }
  for (const [id, def] of Object.entries(towns)) if (!id.startsWith('_')) planOne(T, id, def, out, { placements, npcs, kit, landmarks: landmarks.filter(L => L.house.town === id) });
  if (towns._travellers) planTravellers(T, towns._travellers, out);
  if (kit) planFarms(T, out, { placements, kit });
  if (kit && castle) for (const [id, def] of Object.entries(towns)) if (!id.startsWith('_') && def.walls) planWalls(T, id, def, out, { placements, kit, castle });
  // every fence is solid — yards, front yards, farm fields — by the House Kit's own fence box (owner #254, 2026-12-03:
  // "fences have no collision"); last, so nothing planned above was kept off a fence it could stand behind
  if (kit) for (const fe of out.fences) out.boxes.push(fromKit(fenceBox(fe, kit, (x, z) => T.heightAt(x, z)), { fence: fe.kind, ...(fe.farm ? { farm: fe.farm } : {}) }));
  return out;
}

/**
 * The farms (owner #179, 2026-11-29: "farm is still cut off from the road, and a tent inside the farm isn't right"):
 * every map field gets the House Kit's farm layout — a fence all round with an open gate where it comes nearest a road,
 * a track from the gate to that road (out.tracks: the ground painter wears it in) and a kit hay store beside the gate,
 * outside the fence. The fence, gate and store are kit pieces drawn with the towns; the store is solid (its boxes).
 */
function planFarms(T, out, { placements, kit }) {
  out.tracks = out.tracks || [];
  const roads = T.roads.map(r => ({ pts: r.pts.map(p => [p.x, p.z]), width: r.width }));
  const placed = [...(placements?.buildings || []).filter(b => !b.kit).map(b => [b.at[0], b.at[1], (b.footprint || 6) / 2]), ...(placements?.props || []).map(p => [p.at[0], p.at[1], (p.r || 0.8) + 0.4]), ...['shrines', 'chests', 'objects'].flatMap(k => (placements?.[k] || []).map(p => [p.at[0], p.at[1], 1.2]))];
  const hitPlaced = (x, z, pad) => placed.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + pad);
  const inAnyBox = (x, z, pad) => out.boxes.some(b => toLocalIn(b, x, z, pad));
  const nearRoad = (x, z, pad) => { const r = T.roadAt(x, z, 20); return r && r.d < r.half + pad; };
  const wet = (x, z) => { const w = T.waterAt(x, z); return w && w.depth > -0.15; };
  for (const f of T.map?.fields || []) {        // (a terrain with no map — World Build's generated world — has no farm fields here)
    const skip = (x, z) => nearRoad(x, z, 1.2) || wet(x, z) || hitPlaced(x, z, 0.6) || inAnyBox(x, z, 0.4);
    const clear = (at, facing, w, d) => {
      for (const [x, z] of boxSamples({ x: at[0], z: at[1], hw: w / 2, hd: d / 2, facing }, 1, 0.5)) if (!T.walkable(x, z) || wet(x, z) || nearRoad(x, z, 1.5) || T.fieldAt?.(x, z) || hitPlaced(x, z, 0.5) || inAnyBox(x, z, 0.5) || out.yards.some(y => toLocalIn({ x: y.at[0], z: y.at[1], hw: y.w / 2, hd: y.d / 2, facing: y.facing }, x, z, 0.3))) return false;
      if (out.trees.some(t => toLocalIn({ x: at[0], z: at[1], hw: w / 2, hd: d / 2, facing }, t.x, t.z, t.crown + 0.4))) return false;   // (a town tree's crown)
      const hs = boxSamples({ x: at[0], z: at[1], hw: w / 2, hd: d / 2, facing }, 1.5).map(([x, z]) => T.heightAt(x, z));
      return Math.max(...hs) - Math.min(...hs) < 1.6;                       // (not on a bank: a short plinth)
    };
    const F = planFarm({ at: f.at, size: f.size, yaw: -(f.angle || 0) }, { roads, skip, clear, fence: 'wood', store: { kind: 'haystore' } }, kit);
    for (const fe of F.fences) out.fences.push({ a: [r2(fe.a[0]), r2(fe.a[1])], b: [r2(fe.b[0]), r2(fe.b[1])], kind: fe.kind, y: r2(T.heightAt((fe.a[0] + fe.b[0]) / 2, (fe.a[1] + fe.b[1]) / 2)), farm: f.id });
    if (!F.gate) continue;
    out.props.push({ kind: 'farmgate', at: F.gate.at, facing: F.gate.facing, y: r2(T.heightAt(...F.gate.at)), farm: f.id });
    out.tracks.push({ farm: f.id, pts: F.track.pts, width: F.track.width });
    if (F.store?.ok) {
      const id = `${f.id}_store`, seed = [...id].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7);
      const { house } = houseRecord({ ...F.store.spec, id, seed, name: 'Hay store' }, kit, { groundAt: (x, z) => T.heightAt(x, z) });
      const h = { ...house, town: null, landmark: true, farm: f.id, at: [r2(house.at[0]), r2(house.at[1])], facing: r2(house.facing) || 0 };
      h.door = { ...h.door, at: [r2(h.door.at[0]), r2(h.door.at[1])] };
      out.houses.push(h);
      for (const k of houseBoxes(h, kit)) out.boxes.push(fromKit(k, { house: h.id, ...(k.kind !== 'house' ? { part: k.kind } : {}) }));
    }
  }
}

/**
 * Town walls (2026-11-30, owner: "town WALLS / a keep where they fit a town"): towns.json `walls` = { style (the House
 * Kit's palisade / town / castle / ruin), keep (false, or a keep spec), seed, outline (any castle.json outline number),
 * gate: { width, height } } → the kit's describeCastle round every house of the town with its front and back yard, its
 * market square, its people's spots and hand-placed things; a gatehouse on every road and farm track that crosses the
 * line (each passage at least as wide as the widest road through it + 0.8 m, so walkers and travellers pass between the
 * jambs). Walls are solid (their boxes join P.boxes, `townWall` = the part); the drawing is P.world.
 * A wall that does not fit is LEFT OFF (P.why['walls:<town>'] says why): one that would stand in water, in a field, on a
 * road or a track away from its gates, in a house, a yard or the market, on a hand-placed thing, a shrine, a chest, a
 * quest object, a person's spot, the arena or a bridge. The town's own trees are moved out of its way.
 */
function planWalls(T, id, def, out, { placements, kit, castle }) {
  const Wd = def.walls, place = T.places[id];
  if (!place) return;
  const [cx, cz] = place.at, radius = def.radius || place.radius;
  const why = out.why || (out.why = {});
  const fail = k => { why[`walls:${id}`] = k; return false; };
  // what the wall goes round: every house with its front yard and back yard, the market square, people and things
  const boxes = [];
  for (const h of out.houses.filter(q => q.town === id)) {
    const yd = out.yards.find(v => v.house === h.id)?.d || 0, fr = h.front || 0, f = h.facing, off = (yd - fr) / 2;
    boxes.push({ at: [h.at[0] + Math.sin(f) * off, h.at[1] + Math.cos(f) * off], w: h.w, d: h.d + yd + fr, yaw: f });
  }
  for (const m of out.markets.filter(q => q.town === id)) boxes.push({ at: m.at, w: m.size[0] + 1, d: m.size[1] + 1, yaw: m.yaw });
  const near = (x, z) => Math.hypot(x - cx, z - cz) < radius + 4;
  const things = [];                                                     // [x, z, r]: must be inside, or the wall clear of it
  for (const s of def.spots || []) things.push([s.at[0], s.at[1], 1]);
  for (const s of def.stops || []) things.push([s.at[0], s.at[1], 1]);
  for (const k of def.keep || []) things.push([k[0], k[1], k[2]]);
  for (const s of Object.values(out.spots)) if (s.town === id) things.push([s.at[0], s.at[1], 1]);
  for (const b of placements?.buildings || []) if (!b.kit && near(...b.at)) things.push([b.at[0], b.at[1], (b.footprint || 6) / 2 + 1]);
  for (const k of ['props', 'shrines', 'chests', 'objects']) for (const p of placements?.[k] || []) if (near(...p.at)) things.push([p.at[0], p.at[1], (p.r || 1) + 1]);
  const points = things.flatMap(([x, z, r]) => [[x, z], [x + r, z], [x - r, z], [x, z + r], [x, z - r]]);
  // a junction just outside the houses goes inside too, so every road leaves through its own gate (two roads meeting
  // under one stretch of wall would leave one of them walled off)
  // (with the first `junction` metres of each road out of it, where two roads still run side by side)
  for (const rd of T.roads) for (const end of [0, 1]) {
    const pts = end ? [...rd.pts].reverse() : rd.pts, p0 = pts[0];
    if (Math.hypot(p0.x - cx, p0.z - cz) >= radius + (Wd.junctionReach ?? 12)) continue;
    const r = rd.width / 2 + 3;
    for (const p of pts) { if (Math.hypot(p.x - p0.x, p.z - p0.z) > (Wd.junction ?? 0)) break; points.push([p.x, p.z], [p.x + r, p.z], [p.x - r, p.z], [p.x, p.z + r], [p.x, p.z - r]); }
  }
  // the roads (and farm tracks) near the town: each one that crosses the line gets a gatehouse
  const reach = (pts) => pts.some(([x, z]) => Math.hypot(x - cx, z - cz) < radius + 70);
  const roads = [
    ...T.roads.map(rd => ({ id: rd.id, pts: rd.pts.map(p => [p.x, p.z]), width: rd.width })),
    ...(out.tracks || []).map(t => ({ id: 'track:' + t.farm, pts: t.pts, width: t.width })),
  ].filter(rd => reach(rd.pts));
  // the kit's style with each passage wide enough for this town's roads (a copy: castle.json is not changed)
  const style = Wd.style || 'town', base = castle.styles[style];
  if (!base) return fail('style');
  const widest = Math.max(0, ...roads.filter(rd => rd.pts.some(([x, z]) => Math.hypot(x - cx, z - cz) < radius + 30)).map(rd => rd.width));
  const gw = Math.max(base.gate?.width || 0, Wd.gate?.width ?? widest + 0.8);
  const C2 = { ...castle, styles: { ...castle.styles, [style]: { ...base, gate: { ...base.gate, width: gw, height: Math.max(base.gate?.height || 0, Wd.gate?.height ?? gw * 0.5 + 3) } } } };
  const groundAt = (x, z) => T.heightAt(x, z);
  const c = describeCastle({ style, seed: Wd.seed ?? def.seed ?? 1, wall: true, keep: Wd.keep ?? false, culture: def.culture, enclose: { boxes, points }, roads, outline: Wd.outline }, C2, kit, { groundAt });
  // check it against the whole town and its land, every 0.6 m of every solid piece and step
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const onRoad = (x, z) => roads.find(rd => { for (let q = 0; q < rd.pts.length - 1; q++) if (segD(x, z, rd.pts[q], rd.pts[q + 1]) < rd.width / 2 - 0.15) return true; return false; });
  const arena = Object.entries(T.places).filter(([k, p]) => /arena/.test(k) || p.kind === 'arena').map(([, p]) => p);
  // camps and roam zones (a wall never cuts across where monsters live or walls them in with the town)
  const wild = [...(placements?.camps || []).map(c => [c.at[0], c.at[1], (c.clear || 14) + 2]), ...(placements?.roam || []).map(z => [z.at[0], z.at[1], (z.r || z.radius || 20) + 4])];
  const solids = out.boxes.filter(b => !b.townWall);
  const yards = out.yards.map(y => ({ x: y.at[0], z: y.at[1], hw: y.w / 2, hd: y.d / 2, facing: y.facing }));
  const checkAt = (x, z, what) => {
    const w = T.waterAt(x, z); if (w && w.depth > -0.3) return fail(`${what} in water at ${Math.round(x)},${Math.round(z)}`);
    if (T.fieldAt?.(x, z)) return fail(`${what} in a field at ${Math.round(x)},${Math.round(z)}`);
    if (T.bridges?.some(b => Math.hypot(x - b.at[0], z - b.at[1]) < (b.reach || 6) + 2)) return fail(`${what} on a bridge`);
    const rd = onRoad(x, z); if (rd) return fail(`${what} on ${rd.id} at ${Math.round(x)},${Math.round(z)}`);
    if (things.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r)) return fail(`${what} on a placed thing or a person`);
    if (arena.some(p => Math.hypot(x - p.at[0], z - p.at[1]) < (p.radius || 30) + 3)) return fail(`${what} at the arena`);
    if (wild.some(([wx, wz, r]) => Math.hypot(x - wx, z - wz) < r)) return fail(`${what} across a camp or where monsters roam`);
    return true;
  };
  for (const b of c.boxes) {
    const B = fromKit(b, {});
    if (solids.some(s => boxesOverlap(s, B, 0.05)) || yards.some(y => boxesOverlap(y, B, 0.05))) return fail(`${b.kind} in a house or yard`);
    for (const [x, z] of boxSamples(B, 0.6)) if (!checkAt(x, z, b.kind)) return false;
  }
  for (const s of c.stairs || []) {
    const [a, b] = s.pts, n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5);
    for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[2] + (b[2] - a[2]) * i / n; if (!checkAt(x, z, 'steps')) return false; if (solids.some(q => toLocalIn(q, x, z, 0.2)) || yards.some(q => toLocalIn(q, x, z, 0))) return fail('steps in a house or yard'); }
  }
  if (c.footprint?.line && wild.some(([wx, wz]) => insidePoly(c.footprint.line, wx, wz))) return fail('a camp or roam zone inside the wall');
  // it fits: solid pieces, the drawing, and the town's trees moved out of its way
  for (const b of c.boxes) out.boxes.push(fromKit(b, { townWall: b.kind, town: id }));
  out.world.push(...c.parts);
  // a keep's bailey buildings (great hall, chapel, barracks…) are kit houses: drawn with the town's houses; their
  // colliders are already among the wall's boxes ('bailey <building>')
  c.houses.forEach((hb, k) => out.houses.push({ ...hb.house, id: `${id}_keep${k + 1}`, town: id, landmark: true, keep: true, name: hb.name || hb.house.name }));
  const hit = (x, z, pad) => c.boxes.some(b => toLocalIn(fromKit(b, {}), x, z, pad));
  out.trees = out.trees.filter(t => t.town !== id || !hit(t.x, t.z, t.r + Math.min(2, t.crown * 0.4)));
  out.shrubs = out.shrubs.filter(s => !hit(s.x, s.z, 0.6));
  out.townWalls.push({ town: id, style, stone: c.stone, gates: c.gates.map(gt => ({ at: gt.at, facing: gt.facing, width: gt.width, centre: gt.centre })), towers: c.towers.map(t => ({ at: t.at, r: t.r })), line: c.footprint?.line || [], keep: c.keep ? { at: c.keep.at, bailey: c.keep.bailey, buildings: c.keep.buildings } : null, stats: c.stats });
  return true;
}

/**
 * Travellers on the long roads (owner 2026-11-25: "The world still feels empty"): nameless walkers like the villagers,
 * going out along a road and back, a rest at each end, kept to one side. Same plan everywhere (villagers.js draws them
 * near the camera on the world clock).
 */
function planTravellers(T, cfg, out) {
  const r = rng32(cfg.seed || 77);
  for (const [li, leg] of (cfg.roads || []).entries()) {
    const rd = T.roads.find(x => x.id === leg.road); if (!rd) continue;
    const len = rd.pts[rd.pts.length - 1].s, from = leg.from ?? 0, to = Math.min(len, leg.to ?? len);
    for (let n = 0; n < (leg.count || 2); n++) {
      const side = (r() < 0.5 ? 1 : -1) * (rd.width / 2 - 0.7), route = [];
      const step = 8, there = [];
      for (let s = from; s <= to; s += step) { const p = along(rd.pts, s); there.push({ x: r2(p.x - p.tz * side), z: r2(p.z + p.tx * side), wait: 0 }); }
      const back = [];
      for (let s = to; s >= from; s -= step) { const p = along(rd.pts, s); back.push({ x: r2(p.x + p.tz * side), z: r2(p.z - p.tx * side), wait: 0 }); }
      if (there.length < 2) continue;
      there[there.length - 1].wait = r2(15 + r() * 30); there[there.length - 1].act = 'talk';
      back[back.length - 1].wait = r2(15 + r() * 30); back[back.length - 1].act = 'idle';
      route.push(...there, ...back);
      out.villagers.push({ id: `road${li + 1}_${leg.road}_${n + 1}`, town: 'road', seed: Math.floor(r() * 1e9), speed: r2(1.2 + r() * 0.3), route, traveller: true });
    }
  }
}

/** A kit box ({ at, w, d, yaw }) → the planner's box ({ x, z, hw, hd, facing }). */
const fromKit = (b, extra) => ({ x: b.at[0], z: b.at[1], hw: b.w / 2, hd: b.d / 2, facing: b.yaw, ...extra });

/**
 * Every placements.buildings row with `kit` as a kit house record + its collision boxes. `kit` = { kind (landmark) or
 * type, cells, storeys, style, roofKind, trade, shop, door } (layout.js houseRecord); the row's at / facing place it.
 */
function kitBuildings(T, placements, S, towns) {
  const out = [];
  for (const b of placements?.buildings || []) {
    if (!b.kit) continue;
    const town = Object.keys(towns).find(t => !t.startsWith('_') && T.places[t] && Math.hypot(b.at[0] - T.places[t].at[0], b.at[1] - T.places[t].at[1]) < (towns[t].radius || T.places[t].radius) + 20) || null;
    const seed = [...b.id].reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7);
    const culture = town ? towns[town].culture : undefined;
    const { house } = houseRecord({ seed, culture, ...b.kit, at: b.at, facing: b.facing, id: b.id, name: b.name }, S, { groundAt: (x, z) => T.heightAt(x, z) });
    const h = { ...house, town, landmark: true, at: [r2(house.at[0]), r2(house.at[1])], facing: r2(house.facing) || 0 };
    h.door = { ...h.door, at: [r2(h.door.at[0]), r2(h.door.at[1])] };
    out.push({ house: h, boxes: houseBoxes(h, S).map(k => fromKit(k, { house: h.id, ...(k.kind !== 'house' ? { part: k.kind } : {}) })) });
  }
  return out;
}

function planOne(T, id, def, out, { placements, npcs, kit, landmarks = [] }) {
  const place = T.places[id];
  if (!place) return;
  const cfg = { ...DEFAULTS, ...(def.rules || {}) };
  // the town's House Kit culture: its styles, fences, front and back yard clutter, lamps (the kit's planStreet reads it)
  const cul = (def.culture && kit?.cultures?.[def.culture]) || null;
  const oneStorey = def.oneStorey ?? cul?.oneStorey ?? 0;
  const r = rng32(def.seed || 1);
  const [cx, cz] = place.at;
  const radius = def.radius || place.radius;
  const streets = T.roads.filter(rd => rd.town === id || (def.streets || []).includes(rd.id));
  const allNear = T.roads.filter(rd => rd.pts.some(p => Math.hypot(p.x - cx, p.z - cz) < radius + 40));
  const pads = (T.places[id].pads || []).map(p => ({ x: p.at[0], z: p.at[1], hw: p.size[0] / 2, hd: p.size[1] / 2, facing: p.angle || 0, y: p.levelY, soft: p.soft ?? 2, front: !!p.front }));
  // keep-outs: everything placed by hand (buildings, props, shrines, chests, objects) and every person's spot
  const keep = [];
  const nearTown = (x, z, pad = 30) => Math.hypot(x - cx, z - cz) < radius + pad;
  if (placements) {
    for (const b of placements.buildings || []) if (!b.kit && nearTown(...b.at)) keep.push({ x: b.at[0], z: b.at[1], r: (b.footprint || 6) / 2 + 1.2 });
    for (const k of ['props', 'shrines', 'chests', 'objects']) for (const p of placements[k] || []) if (nearTown(...p.at)) keep.push({ x: p.at[0], z: p.at[1], r: (p.r || 1) + (k === 'shrines' ? 3 : 1) });
  }
  for (const s of def.spots || []) keep.push({ x: s.at[0], z: s.at[1], r: s.clear ?? 2.2 });
  for (const k of def.keep || []) keep.push({ x: k[0], z: k[1], r: k[2] });
  for (const L of landmarks) keep.push({ x: L.house.door.at[0], z: L.house.door.at[1], r: 1.8 });   // a kit building's doorway and steps stay clear (no lamp, no stall)
  for (const st of def.stops || []) keep.push({ x: st.at[0], z: st.at[1], r: 1.8 });      // where villagers linger stays open
  // (a market trader stands where the market puts them — behind a stall — so their old spot keeps nothing clear)
  const traders = new Set((def.market?.traders || []).map(t => t.npc));
  if (npcs) for (const [nid, n] of Object.entries(npcs)) if (n.at && nearTown(...n.at) && !traders.has(nid) && !(def.spots || []).some(s => s.npc === nid)) keep.push({ x: n.at[0], z: n.at[1], r: 1.6 });
  const stallsAt = (def.stalls || []).map(s => ({ x: s.at[0], z: s.at[1], hw: 1.8, hd: 1.3, facing: s.facing || 0 }));

  // own = the street a house fronts: it may stand right at that street's edge (a curve may poke in a hand's width);
  // every other street keeps its full clearance
  // only the segments near this town (a main road runs on for a kilometre), bucketed on an 8 m grid
  const segGrid = new Map(), SG = 8;
  for (const rd of allNear) for (let q = 0; q < rd.pts.length - 1; q++) {
    const a = rd.pts[q], b = rd.pts[q + 1];
    if (Math.hypot(a.x - cx, a.z - cz) > radius + 40) continue;
    const pad = rd.width / 2 + 3;
    for (let i = Math.floor((Math.min(a.x, b.x) - pad) / SG); i <= Math.floor((Math.max(a.x, b.x) + pad) / SG); i++)
      for (let k = Math.floor((Math.min(a.z, b.z) - pad) / SG); k <= Math.floor((Math.max(a.z, b.z) + pad) / SG); k++) {
        const key = i * 4096 + k; if (!segGrid.has(key)) segGrid.set(key, []); segGrid.get(key).push([rd, a, b]);
      }
  }
  const inRoad = (x, z, pad, own = null) => {
    for (const [rd, a, b] of segGrid.get(Math.floor(x / SG) * 4096 + Math.floor(z / SG)) || []) if (segDist(x, z, a, b) < rd.width / 2 + (rd === own ? -0.2 : pad)) return rd;
    return null;
  };
  const inPad = (x, z, pad = 0.6, except = null) => pads.some(p => { if (p === except) return false; const [lx, lz] = toLocal(p, x, z); return Math.abs(lx) < p.hw + pad && Math.abs(lz) < p.hd + pad; });
  const inKeep = (x, z, pad = 0) => keep.some(k => Math.hypot(x - k.x, z - k.z) < k.r + pad);
  // a kit building's footprint (grown by a metre: a walk round it, its steps and lanterns) is taken before any house
  const mine = landmarks.map(L => { const h = L.house; return { x: h.at[0], z: h.at[1], hw: h.w / 2 + 1, hd: h.d / 2 + 1, facing: h.facing }; });
  const why = out.why || (out.why = {});
  let tag = '';
  const no = k => { why[k] = (why[k] || 0) + 1; if (out.trace && tag) (out.trace[tag] = out.trace[tag] || []).push(k); return false; };
  const free = (b, { roadPad = 0.35, padPad = 0.6, keepPad = 0, slack = 0.05, sampleStep = 1, own = null, exceptPad = null } = {}) => {
    if (mine.some(h => boxesOverlap(h, b, slack))) return no('house');
    if (stallsAt.some(s => boxesOverlap(s, b, -0.5))) return no('stall');
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of boxSamples(b, sampleStep)) {
      if (Math.hypot(x - cx, z - cz) > radius) return no('radius');
      { const hit = inRoad(x, z, roadPad, own); if (hit) return no('road:' + hit.id); }
      if (inPad(x, z, padPad, exceptPad)) return no('pad');
      if (inKeep(x, z, keepPad)) return no('keep');
      if (!T.walkable(x, z) || T.waterAt(x, z)?.depth > -0.3) return no('ground');
      if (T.fieldAt?.(x, z)) return no('field');                    // a farm field is not a building plot (owner #125)
      const y = T.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    return { lo, hi };
  };

  // ---------------------------------------------------------------- 1. the market square, then houses along every street
  // (2026-11-30, owner: "yes to updating oathwild" — the House Kit's round-4 town planner: front yards with a fence, an
  // open gate and a path, alleys a cart wide, detached houses toward the edge, back yards, market streets and a market
  // square with stalls and shops round it. The kit plans; this file only says where it may build: fit() refuses a plot
  // or a prop on another street, a square, water, a field, a hand-placed thing, a person's spot or a slope too steep.)
  const st = { ...(def.streetRules || {}) };
  let n = 0;
  // every planned house's real roof reach (eaves, signs, jetty — housekit/js/envelope.js): no two roofs meet across
  // streets or round a bend (2026-11-30, owner: "potential clipping between houses, especially the corners of the roofs")
  const reach = [];
  const g = (x, z) => T.heightAt(x, z);
  const toPl = b => ({ x: b.at[0], z: b.at[1], hw: b.w / 2, hd: b.d / 2, facing: b.yaw });
  const yAt = (x, z) => r2(T.heightAt(x, z));
  const nearCentreLine = (x, z, d) => { for (const [, a, b] of segGrid.get(Math.floor(x / SG) * 4096 + Math.floor(z / SG)) || []) if (segDist(x, z, a, b) < d) return true; return false; };
  // a kit house record → the town's house (its colliders = the kit's own boxes, its back yard for the drawing)
  const addHouse = (rec, street) => {
    const h = { ...rec.house, id: `${id}_h${++n}`, town: id, street };
    delete h.yard;
    if (rec.plot?.gate) h.gate = rec.plot.gate;
    out.houses.push(h);
    for (const k of houseBoxes(h, kit)) out.boxes.push(fromKit(k, { house: h.id, ...(k.kind !== 'house' ? { part: k.kind } : {}) }));
    const yd = rec.plot?.yard || 0;
    if (yd) {
      const c = Math.cos(h.facing), sn = Math.sin(h.facing), off = h.d / 2 + yd / 2;
      const at = [r2(h.at[0] + off * sn), r2(h.at[1] + off * c)];
      out.yards.push({ at, w: h.w, d: yd, facing: h.facing, house: h.id, y: yAt(...at) });
    }
    return h;
  };
  // a kit prop → the town's prop; a solid one is a collider (a round one a circle — lessons rule 25) and kept clear
  const addProp = (p, extra = {}) => {
    const q = { ...p, y: yAt(...p.at), facing: p.facing || 0, ...extra };
    if (q.kind === 'lantern') q.lamp = true;
    out.props.push(q);
    const c = colliderOf(p.kind, kit);
    if (!c) return;
    if (/^(fountain|well)$/.test(p.kind)) out.circles.push({ x: p.at[0], z: p.at[1], r: c[0] / 2 });
    else out.boxes.push({ x: p.at[0], z: p.at[1], hw: c[0] / 2, hd: c[1] / 2, facing: p.facing || 0, prop: p.kind, ...(p.kind === 'marketstall' ? { stall: true } : {}) });
  };
  const solidBox = (kind, b) => { const c = colliderOf(kind, kit); return c ? { x: b.at[0], z: b.at[1], hw: c[0] / 2, hd: c[1] / 2, facing: b.yaw } : null; };
  // where a street prop, a lamp or a stall may stand
  const propFit = (b, kind, { square = null } = {}) => {
    const [x, z] = b.at, B = toPl(b);
    if (Math.hypot(x - cx, z - cz) > radius) return false;
    if (inKeep(x, z, 0.4) || (!square && inPad(x, z, 0))) return false;
    if (mine.some(m => boxesOverlap(m, B, 0))) return false;
    if (out.circles.some(q => Math.hypot(q.x - x, q.z - z) < q.r + Math.max(b.w, b.d) / 2)) return false;
    if (!T.walkable(x, z) || T.waterAt(x, z)?.depth > -0.3) return false;
    // a lamp stands on its lane's edge; anything else (and every stall on a square) keeps off every road
    if (kind === 'lantern') { if (nearCentreLine(x, z, 1.6)) return false; }
    else for (const [sx, sz] of boxSamples(B, 0.7)) if (inRoad(sx, sz, 0.3)) return false;
    const sb = solidBox(kind, b); if (sb) mine.push(sb);
    return true;
  };

  // the market square (towns.json `market`): a paved square with a kerb, the centre piece, rows of stalls clear of the
  // roads that cross it, shops round it where they fit; the town's traders stand behind the stalls
  if (def.market && kit) {
    const M = def.market, pad = M.pad != null ? (T.places[id].pads || [])[M.pad] : null;
    const at = pad ? pad.at : M.at, size = pad ? pad.size : M.size, yaw = pad ? (pad.angle || 0) : (M.yaw || 0);
    const padBox = pad ? pads[M.pad] : null;
    const c0 = Math.cos(yaw), s0 = Math.sin(yaw), local = M.centreAt ? (() => { const dx = M.centreAt[0] - at[0], dz = M.centreAt[1] - at[1]; return [dx * c0 - dz * s0, dx * s0 + dz * c0]; })() : null;
    const P = planMarket({ id: `${id}_market`, at, size, yaw, surface: M.surface, centre: M.centre, centreAt: local, shops: M.shops, stalls: M.stalls, culture: def.culture, seed: def.seed || 1 }, kit, {
      groundAt: g, reach,
      fit: (b, info) => {
        if (info.what === 'prop') return propFit(b, info.kind, { square: true });
        tag = 'shop:' + info.edge; const B = toPl(b), ok = free(B, { padPad: 0.2, exceptPad: padBox, keepPad: 0.3 }); tag = '';
        if (!ok || ok.hi - ok.lo > cfg.plinthMax) return false;
        mine.push(B); return true;
      },
    });
    mine.push({ x: at[0], z: at[1], hw: size[0] / 2 + 0.3, hd: size[1] / 2 + 0.3, facing: yaw });
    for (const rec of P.houses) addHouse(rec, 'square');
    for (const p of P.props) addProp(p, { market: true });
    out.world.push(...P.world);
    // the traders: each to the free stall nearest where they stood before, behind its counter, facing the square
    const taken = new Set(), traders = {};
    for (const t of M.traders || []) {
      const was = t.near || at;
      let best = null;
      for (const [k, sl] of P.info.stallList.entries()) if (!taken.has(k)) { const d = Math.hypot(sl.at[0] - was[0], sl.at[1] - was[1]); if (!best || d < best.d) best = { k, d, sl }; }
      if (!best) continue;
      taken.add(best.k);
      const { sl } = best, face = r2(Math.atan2(sl.at[0] - sl.behind[0], sl.at[1] - sl.behind[1]));
      traders[t.npc] = { at: [r2(sl.behind[0]), r2(sl.behind[1])], face, idle: t.idle || 'shopkeeper', town: id, stall: sl.at };
    }
    for (const [npc, s] of Object.entries(traders)) out.spots[npc] = s;
    out.markets.push({ ...P.info, town: id, traders: Object.keys(traders) });
  }

  // the streets, widest first: each is the kit's planStreet along the part of the road inside the town
  const order = [...streets].sort((a, b) => b.width - a.width);
  for (const [si, rd] of order.entries()) {
    const rule = { ...cfg, ...(st[rd.id] || st[rd.class] || {}) };
    if (rule.none) continue;
    // the stretches of the road inside the town (a main road runs on for a kilometre)
    const runs = []; let cur = [];
    for (const p of rd.pts) { if (Math.hypot(p.x - cx, p.z - cz) < radius + 6) cur.push([p.x, p.z]); else if (cur.length) { runs.push(cur); cur = []; } }
    if (cur.length) runs.push(cur);
    const sides = rule.sides ? (rule.sides.includes(-1) && rule.sides.includes(1) ? 'both' : rule.sides.includes(-1) ? 'right' : 'left') : 'both';
    for (const [ri, pts] of runs.entries()) {
      if (pts.length < 2) continue;
      const fit = (b, info) => {
        if (info.what === 'prop') return propFit(b, info.kind);
        tag = `${rd.id}/${info.side}/${Math.round(info.u)}`;
        const H = toPl(info.house), F = toPl(info.front), B = info.back && toPl(info.back);
        const okH = free(H, { own: rd, roadPad: 2 });          // (its sides keep 2 m from any other street too)
        const okF = okH && (okH.hi - okH.lo <= rule.plinthMax || no('slope')) && free(F, { own: rd, keepPad: 0.2 });
        const okB = okF && (!B || free(B, { roadPad: 0.6, slack: 0.1 }));
        const ok = okB && (!B || okB.hi - okB.lo <= 1.6 || no('yard slope'));
        tag = '';
        if (!ok) return false;
        mine.push(H, F); if (B) mine.push(B);
        return true;
      };
      const P = planStreet({
        id: runs.length > 1 ? `${rd.id}_${ri + 1}` : rd.id, pts, width: rd.width, lane: false, sides, market: !!rule.market, startAt: rule.startAt,
        culture: def.culture, seed: (def.seed || 1) * 31 + si * 7 + ri,
        cells: { wide: rule.widths, deep: rule.depths, storeys: rule.storeys, shop: rule.shops ?? 0, oneStorey, yard: rule.yard, ...(rule.front ? { front: rule.front } : {}) },
      }, kit, { groundAt: g, fit, reach, coreAt: (x, z) => Math.hypot(x - cx, z - cz) < radius * cfg.core });
      for (const rec of P.houses) addHouse(rec, rd.id);
      for (const f of P.fences) out.fences.push({ ...f, y: yAt((f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2) });
      for (const p of P.props) addProp(p);
      out.world.push(...P.lanes);
    }
  }

  // ---------------------------------------------------------------- 3. hand-placed stalls and props (towns.json)
  for (const s of def.stalls || []) {
    out.props.push({ kind: s.kind || 'stall', at: s.at, facing: s.facing || 0, y: r2(T.heightAt(...s.at)), colour: s.colour });
    out.boxes.push({ x: s.at[0], z: s.at[1], hw: 1.45, hd: 0.7, facing: s.facing || 0, stall: true });
  }
  for (const p of def.props || []) {
    out.props.push({ ...p, y: r2(T.heightAt(...p.at)), facing: p.facing || 0 });
    if (p.solid) out.circles.push({ x: p.at[0], z: p.at[1], r: p.solid });
  }

  // ---------------------------------------------------------------- 4. terrace walls: where a pad stands over the ground round it
  for (const p of pads) {
    const cs = boxCorners(p, 0.15);
    for (let e = 0; e < 4; e++) {
      const a = cs[e], b = cs[(e + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(L);
      // outward normal of this edge
      const ex = (b[0] - a[0]) / L, ez = (b[1] - a[1]) / L;
      let onx = ez, onz = -ex; { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if ((mx - p.x) * onx + (mz - p.z) * onz < 0) { onx = -onx; onz = -onz; } }
      let run = null;
      const flush = () => { if (run && run.n >= 2) out.walls.push({ a: run.a, b: run.b, y0: r2(run.lo), y1: r2(p.y + 0.45), pad: true }); run = null; };
      for (let i = 0; i <= steps; i++) {
        const x = a[0] + ex * L * i / steps, z = a[1] + ez * L * i / steps;
        const below = T.heightAt(x + onx * (p.soft + 0.3), z + onz * (p.soft + 0.3));
        const drop = p.y - below;
        if (drop > 0.55 && !inRoad(x, z, 1.2) && !inRoad(x + onx * p.soft, z + onz * p.soft, 1.2)) {
          if (!run) run = { a: [r2(x), r2(z)], b: [r2(x), r2(z)], lo: below, n: 0 };
          run.b = [r2(x), r2(z)]; run.lo = Math.min(run.lo, below); run.n++;
        } else flush();
      }
      flush();
    }
  }
  for (const w of out.walls) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    out.boxes.push({ x: (w.a[0] + w.b[0]) / 2, z: (w.a[1] + w.b[1]) / 2, hw: L / 2, hd: 0.25, facing: Math.atan2(-(w.b[1] - w.a[1]), w.b[0] - w.a[0]), wall: true });
  }

  // ---------------------------------------------------------------- 4b. a few big trees in open ground (crown clear of every roof)
  // (Tree Kit round 3, owner 2026-11-30: "Add more trees than before to the main village": more of them, of more kinds —
  // shade trees, blossom and fruit trees on the open ground, and a fruit tree in many back yards, below)
  const treeKinds = def.trees || [['oak-a', 2], ['maple', 2], ['birch', 1.5], ['beech', 1], ['blossom', 1.5], ['apple', 1.5], ['pear', 1], ['cherry', 1], ['oak-b', 0.6]];
  const placedT = [];
  for (let k = 0; k < (def.treeTries ?? 420) && placedT.length < (def.treeCount ?? 16); k++) {
    const a = r() * Math.PI * 2, d = radius * (0.25 + 0.72 * Math.sqrt(r())), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const art = pickW(r, treeKinds), sp = TREE_SPECIES[art], scale = 0.95 + r() * 0.25, crown = sp.crown * scale, trunk = sp.trunk * scale;
    if (inRoad(x, z, trunk + 1.2) || inPad(x, z, crown * 0.5) || inKeep(x, z, crown * 0.6) || !T.walkable(x, z)) continue;
    // never in a farm field: a tree among the crops left a bare patch in the wheat (owner #266)
    if (T.fieldAt && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([u, v]) => T.fieldAt(x + u * crown * 0.7, z + v * crown * 0.7))) continue;
    if (out.boxes.some(b => toLocalIn(b, x, z, crown + 0.4)) || mine.some(b => toLocalIn(b, x, z, trunk + 0.6))) continue;
    if (placedT.some(t => Math.hypot(t.x - x, t.z - z) < (t.crown + crown) * 0.9)) continue;
    const t = { art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(r() * 6.283), scale: r2(scale), r: r2(trunk), h: r2(sp.h * scale), crown: r2(crown), town: id };
    placedT.push(t); out.trees.push(t);
  }

  // ---------------------------------------------------------------- 4b2. a tree at the corners of each paved square / yard
  // pad (blossom and fruit trees: the square is where people meet), where the crown clears every house and stall
  const padTrees = def.padTrees || [['blossom-small', 3], ['apple-yard', 1], ['plum-yard', 1], ['pear-yard', 1]];
  for (const pd of pads) {
    const c = Math.cos(pd.facing), sn = Math.sin(pd.facing);
    let n = 0;
    for (const [ux, uz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [-0.55, -0.6], [0.55, -0.6], [0.55, 0.6], [-0.55, 0.6], [0, -0.7], [0, 0.7]]) {
      if (n >= 4) break;
      const art = pickW(r, padTrees), sp = TREE_SPECIES[art]; if (!sp) continue;
      const scale = 0.9 + r() * 0.15, crown = sp.crown * scale, trunk = sp.trunk * scale;
      const lx = ux * (pd.hw - 2.6), lz = uz * (pd.hd - 2.6), x = pd.x + lx * c + lz * sn, z = pd.z - lx * sn + lz * c;
      if (out.boxes.some(b => toLocalIn(b, x, z, crown + 0.3)) || out.circles.some(q => Math.hypot(q.x - x, q.z - z) < q.r + trunk + 1.5)) continue;
      if (out.props.some(q => q.at && Math.hypot(q.at[0] - x, q.at[1] - z) < 2) || out.trees.some(t => Math.hypot(t.x - x, t.z - z) < (t.crown + crown) * 0.75) || inKeep(x, z, 1.5) || inRoad(x, z, trunk + 0.8)) continue;
      out.trees.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(r() * 6.283), scale: r2(scale), r: r2(trunk), h: r2(sp.h * scale), crown: r2(crown), town: id, square: true }); n++;
    }
  }

  // ---------------------------------------------------------------- 4c. back yards: a small fruit tree near the far fence in
  // many of them, and a flowering bush or two in the corners (the crown clears the house; nothing on a yard's clutter)
  const yardTrees = def.yardTrees || [['apple-yard', 3], ['pear-yard', 1.5], ['plum-yard', 1.5]];
  const yardShrubs = def.yardShrubs || [['rose-bush', 3], ['hydrangea', 2], ['lilac', 1.5], ['boxwood', 2], ['elderflower', 1], ['berry-bush', 1]];
  const myHouses = new Set(out.houses.filter(h => h.town === id).map(h => h.id));
  const clutterNear = (x, z, d) => out.props.some(pp => pp.at && Math.hypot(pp.at[0] - x, pp.at[1] - z) < d);
  for (const y of out.yards) {
    if (!myHouses.has(y.house)) continue;
    const c = Math.cos(y.facing), sn = Math.sin(y.facing);
    const W = (lx, lz) => [y.at[0] + lx * c + lz * sn, y.at[1] - lx * sn + lz * c];
    if (y.d >= 4 && r() < (def.yardTreeShare ?? 0.55)) {
      const art = pickW(r, yardTrees), sp = TREE_SPECIES[art];
      if (sp) {
        const scale = 0.9 + r() * 0.2, crown = sp.crown * scale, trunk = sp.trunk * scale;
        const [x, z] = W((r() - 0.5) * Math.max(0, y.w - 3), y.d / 2 - 1.4);
        if (!inRoad(x, z, trunk + 0.8) && !clutterNear(x, z, 1.4) && !out.boxes.some(b => toLocalIn(b, x, z, crown + 0.3)) && !out.trees.some(t => Math.hypot(t.x - x, t.z - z) < (t.crown + crown) * 0.75)) {
          out.trees.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(r() * 6.283), scale: r2(scale), r: r2(trunk), h: r2(sp.h * scale), crown: r2(crown), town: id, yard: y.house });
        }
      }
    }
    const nS = r() < 0.35 ? 0 : r() < 0.7 ? 1 : 2;
    for (let k = 0; k < nS; k++) {
      const art = pickW(r, yardShrubs), side = k % 2 ? 1 : -1, far = r() < 0.5 ? 1 : -1;
      const [x, z] = W(side * (y.w / 2 - 0.9), far * (y.d / 2 - 0.9));
      if (clutterNear(x, z, 1.1) || inRoad(x, z, 0.8)) continue;
      out.shrubs.push({ art, x: r2(x), z: r2(z), y: r2(T.heightAt(x, z)), rot: r2(r() * 6.283), h: r2((art === 'lilac' || art === 'elderflower' ? 2.6 : 1.3) * (0.85 + r() * 0.3)) });
    }
  }

  // ---------------------------------------------------------------- 5. people's work spots
  for (const s of def.spots || []) if (s.npc) out.spots[s.npc] = { at: s.at, face: s.face ?? 0, idle: s.idle || null, town: id };

  // ---------------------------------------------------------------- 6. the street graph + villagers
  buildGraph(out, streets, id, cx, cz, radius + 6);
  makeVillagers(out, id, def, r);
}
/** Which side of a square's edge is outside the square. */
function squareSide(rd, pads) {
  const a = rd.pts[0], b = rd.pts[rd.pts.length - 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const tx = b.x - a.x, tz = b.z - a.z, nx = -tz, nz = tx;          // side +1 normal
  const p = pads.find(q => Math.hypot(q.x - mx, q.z - mz) < Math.hypot(q.hw, q.hd) + 1) || pads[0];
  return (mx - p.x) * nx + (mz - p.z) * nz > 0 ? 1 : -1;            // the side whose normal points away from the middle
}
function toLocalIn(b, x, z, pad) { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad; }

/** Street sample points every ~6 m as nodes; consecutive points joined; ends within 3.5 m of any node joined (junctions). */
function buildGraph(out, streets, town, cx, cz, reach) {
  const G = out.graph, base = G.nodes.length;
  const lines = [];
  for (const rd of streets) {
    const len = rd.pts[rd.pts.length - 1].s, k = Math.max(1, Math.round(len / 6));
    let ids = [];
    const end = () => { if (ids.length > 1) lines.push(ids); ids = []; };
    for (let i = 0; i <= k; i++) {
      const p = along(rd.pts, len * i / k);
      if (Math.hypot(p.x - cx, p.z - cz) > reach) { end(); continue; }      // only the part of a long road inside the town
      const id = G.nodes.length; G.nodes.push({ x: r2(p.x), z: r2(p.z), town, road: rd.id, half: rd.width / 2 });
      if (ids.length) G.edges.push([ids[ids.length - 1], id, r2(len / k)]);
      ids.push(id);
    }
    end();
  }
  // a connector may not cut through a house
  const blocked = (a, b) => { const A = G.nodes[a], B = G.nodes[b], n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 0.5); for (let i = 0; i <= n; i++) { const x = A.x + (B.x - A.x) * i / n, z = A.z + (B.z - A.z) * i / n; if (out.boxes.some(bx => toLocalIn(bx, x, z, 0.3))) return true; } return false; };
  // where two streets cross mid-way (neither ends there), join their closest points
  for (let li = 0; li < lines.length; li++) for (let lj = li + 1; lj < lines.length; lj++) {
    let best = null;
    for (const a of lines[li]) for (const b of lines[lj]) { const d = Math.hypot(G.nodes[a].x - G.nodes[b].x, G.nodes[a].z - G.nodes[b].z); if (d < 4.5 && (!best || d < best[2])) best = [a, b, d]; }
    if (best && !blocked(best[0], best[1])) G.edges.push([best[0], best[1], r2(best[2])]);
  }
  for (const ids of lines) for (const e of [ids[0], ids[ids.length - 1]]) {
    let best = -1, bd = 3.5;
    for (let j = base; j < G.nodes.length; j++) {
      if (ids.includes(j)) continue;
      const d = Math.hypot(G.nodes[j].x - G.nodes[e].x, G.nodes[j].z - G.nodes[e].z);
      if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0 && !blocked(e, best)) G.edges.push([e, best, r2(bd)]);
    else {   // a junction onto the middle of another street: nearest node of any other line within 7 m
      let b2 = -1, d2 = 7;
      for (const other of lines) if (other !== ids) for (const j of other) { const d = Math.hypot(G.nodes[j].x - G.nodes[e].x, G.nodes[j].z - G.nodes[e].z); if (d < d2) { d2 = d; b2 = j; } }
      if (b2 >= 0 && !blocked(e, b2)) G.edges.push([e, b2, r2(d2)]);
    }
  }
}

/** Shortest path on the graph (Dijkstra; towns are small). */
export function graphPath(G, from, to) {
  const n = G.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  // (rebuilt when another town has added streets since; kept off the plan's JSON)
  if (!G._adj || G._adj.length !== n || G._adjE !== G.edges.length) { const a = Array.from({ length: n }, () => []); for (const [p, q, w] of G.edges) { a[p].push([q, w]); a[q].push([p, w]); } Object.defineProperty(G, '_adj', { value: a, writable: true, configurable: true }); Object.defineProperty(G, '_adjE', { value: G.edges.length, writable: true, configurable: true }); }
  const adj = G._adj;
  dist[from] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === to) break;
    done[u] = 1;
    for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
  }
  if (!Number.isFinite(dist[to])) return null;
  const path = []; for (let v = to; v >= 0; v = prev[v]) path.unshift(v);
  return path;
}
function nearestNode(G, x, z, town) { let best = -1, bd = Infinity; G.nodes.forEach((p, i) => { if (p.town !== town) return; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = i; } }); return best; }

const ACTS = [['idle', 5], ['talk', 2], ['look', 1]];
function makeVillagers(out, town, def, r) {
  const G = out.graph, count = def.villagers ?? 12;
  const homes = out.houses.filter(h => h.town === town);
  // (a door behind a front yard is reached through its garden gate: street → gate → door, and back out the same way)
  const stops = [...homes.map(h => ({ at: h.door.at, kind: 'door', via: h.gate || null })), ...(def.stops || []).map(s => ({ at: s.at, kind: s.kind || 'square', face: s.face }))];
  if (!stops.length || !G.nodes.length) return;
  for (let v = 0; v < count; v++) {
    const route = [];
    let cur = stops[Math.floor(r() * stops.length)];
    const first = cur, legs = 6 + Math.floor(r() * 4);
    const keepRight = (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6);
    for (let l = 0; l <= legs; l++) {
      const next = l === legs ? first : r() < 0.45 && def.stops?.length ? (() => { const s = def.stops[Math.floor(r() * def.stops.length)]; return { at: s.at, kind: s.kind || 'square', face: s.face }; })() : stops[Math.floor(r() * stops.length)];
      const a = nearestNode(G, ...(cur.via || cur.at), town), b = nearestNode(G, ...(next.via || next.at), town);
      const path = a >= 0 && b >= 0 ? graphPath(G, a, b) : null;
      if (!path) continue;
      if (cur.via) route.push({ x: r2(cur.via[0]), z: r2(cur.via[1]), wait: 0 });
      // walk: door → the street → along it (kept to one side) → the street by the next stop → the stop
      const pts = path.map(i => G.nodes[i]);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
        let tx = q.x - o.x, tz = q.z - o.z; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
        const k = Math.min(keepRight, Math.max(0, p.half - 0.5));
        route.push({ x: r2(p.x - tz * k), z: r2(p.z + tx * k), wait: 0 });
      }
      if (next.via) route.push({ x: r2(next.via[0]), z: r2(next.via[1]), wait: 0 });
      const act = next.kind === 'door' ? 'idle' : pickW(r, ACTS);
      route.push({ x: next.at[0], z: next.at[1], wait: r2(next.kind === 'door' ? 4 + r() * 10 : 8 + r() * 22), act, face: next.face ?? null });
      cur = next;
    }
    if (route.length > 2) out.villagers.push({ id: `${town}_v${v + 1}`, town, seed: Math.floor(r() * 1e9), speed: r2(1.15 + r() * 0.35), route });
  }
}
