// Larkfield — where the farm's animal buildings and pastures stand (PLAN §2.8), worked out ONCE in the sim so the
// renderer, the Fauna Kit's farm door (faunakit/js/farm.js createFarmAnimals) and the sim agree. PURE.
//
// Sources: data/world/map.json farm (baked from brief.json places.lark_hollow.farm): `plots` (farm-local rects
// [x0, z0, x1, z1] from the farm's middle) and `pastures` ({ <plot>: { rect, gate: { at, side, width } } } — the fenced
// grass joined to that plot's building; its fence runs are data/farm-dressing.json `fences`, drawn and walked);
// data/buildings.json `yard` = [wide, deep] metres of the House Kit workyard that draws the building (data/world/pieces.json).
//
//   farmPlaces(data, farm)              → { origin, plots: { id: world rect }, pastures: { plot: { rect, gate } } (world) }
//   buildingPlace(data, farm, b, i)     → { at [x, z], facing (House Kit workyard facing: 0 = its front to −z), front [dx, dz],
//                                         footprint [x0, z0, x1, z1], door [x, z] } — a building on its plot, front to the farm lane
//   pastureOf(data, farm, b)            → { id, building, rect, gate: { at, side, width } } | null   (world metres)
//   tileRect(farm, rect)                a world rect → a farm tile rect [i, j, w, h]
//   clearRects(farm, tileRects)         scrub, stones, sticks, stumps and logs off those tiles → [[i, j]…] changed
import { GROUND, inFarm, idx } from './farm.js';

const r2 = v => Math.round(v * 100) / 100;
export function farmPlaces(data, farm) {
  const F = data?.world?.map?.farm || {};
  const o = F.origin || [farm.x0 + farm.w / 2, farm.z0 + farm.h / 2];
  const W = r => [o[0] + r[0], o[1] + r[1], o[0] + r[2], o[1] + r[3]];
  const plots = {}, pastures = {};
  for (const [k, r] of Object.entries(F.plots || {})) plots[k] = W(r);
  for (const [k, p] of Object.entries(F.pastures || {})) {
    if (k.startsWith('_') || !p?.rect) continue;
    pastures[k] = { rect: W(p.rect), gate: { at: [o[0] + p.gate.at[0], o[1] + p.gate.at[1]], side: p.gate.side, width: p.gate.width ?? 2.4 } };
  }
  return { origin: o, plots, pastures };
}

export function buildingPlace(data, farm, b, i = 0) {
  const P = farmPlaces(data, farm), row = data.buildings?.[b.kind] || {};
  const [w, d] = row.yard || [3, 3];
  let at;
  const plot = P.plots[b.plot ?? row.plot];
  if (plot) at = [(plot[0] + plot[2]) / 2, (plot[1] + plot[3]) / 2];
  else at = [P.origin[0] - 36 + i * 3.5, P.origin[1] - 30];        // hives and troughs: a row by the coop plot's north side
  // the front faces the farm lane (it runs east–west through the farm's middle): north of it → south, south of it → north
  const front = at[1] < P.origin[1] ? [0, 1] : [0, -1];
  const facing = r2(Math.atan2(-front[0], -front[1]));
  const footprint = [at[0] - w / 2, at[1] - d / 2, at[0] + w / 2, at[1] + d / 2].map(r2);
  const door = [r2(at[0] + front[0] * (d / 2 + 1)), r2(at[1] + front[1] * (d / 2 + 1))];
  return { at: at.map(r2), facing, front, footprint, door };
}

export function pastureOf(data, farm, b) {
  const row = data.buildings?.[b.kind];
  if (!row?.holds?.some(k => data.animals?.[k]?.grazes)) return null;
  const p = farmPlaces(data, farm).pastures[b.plot ?? row.plot];
  return p ? { id: 'pasture_' + (b.plot ?? row.plot), building: b.id, rect: p.rect.map(r2), gate: { at: p.gate.at.map(r2), side: p.gate.side, width: p.gate.width } } : null;
}

export function tileRect(farm, r) {
  const i0 = Math.floor(r[0] - farm.x0), j0 = Math.floor(r[1] - farm.z0), i1 = Math.ceil(r[2] - farm.x0), j1 = Math.ceil(r[3] - farm.z0);
  return [i0, j0, i1 - i0, j1 - j0];
}

export function clearRects(farm, rects) {
  const out = [];
  for (const [i0, j0, w, h] of rects) for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) {
    if (!inFarm(farm, i, j)) continue;
    const k = idx(farm, i, j);
    if (!farm.debris[k]) continue;
    farm.debris[k] = 0; if (farm.ground[k] === GROUND.debris) farm.ground[k] = GROUND.grass;
    out.push([i, j]);
  }
  return out;
}
