// Vehicle Kit — a model's facts without three.js (PURE): sockets, wheels, size, parts and triangle counts. The tests, the
// review page's side panel and a game's data checks read this; nothing here draws.
//
//   modelSpec(id) → { id, implement, dims, sockets, wheels, movers, parts: [{ name, kind, size, cell, tris }],
//                     tris: { body, wheels, movers, total }, cells: [cell ids used], bounds: { min, max } }
import { createGeo } from './geo.js';
import { buildBody, buildWheel, buildMover } from './models.js';

const cache = new Map();
export function modelSpec(id) {
  if (cache.has(id)) return cache.get(id);
  const g = createGeo(), b = buildBody(id, g), body = g.out();
  let wheelTris = 0, moverTris = 0;
  const wheelParts = [];
  for (const w of b.wheels) { const gw = createGeo(); buildWheel(w.kind, w.r, w.width, gw); const o = gw.out(); wheelTris += o.tris; wheelParts.push(...o.parts); }
  for (const m of b.movers) { const gm = createGeo(); buildMover(m, gm); moverTris += gm.out().tris; }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < body.position.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], body.position[i + k]); max[k] = Math.max(max[k], body.position[i + k]); }
  for (const w of b.wheels) { min[1] = Math.min(min[1], w.at[1] - w.r); max[1] = Math.max(max[1], w.at[1] + w.r); for (const k of [0, 2]) { const e = k === 0 ? (w.fixed ? w.r : w.width / 2) : (w.fixed ? w.width / 2 : w.r); min[k] = Math.min(min[k], w.at[k] - e); max[k] = Math.max(max[k], w.at[k] + e); } }
  const cells = [...new Set([...body.parts, ...wheelParts].map(p => p.cell).filter(c => c != null))];
  const spec = {
    id, implement: b.implement, dims: b.dims, sockets: b.sockets, wheels: b.wheels, movers: b.movers, parts: body.parts,
    tris: { body: body.tris, wheels: wheelTris, movers: moverTris, total: body.tris + wheelTris + moverTris }, cells,
    bounds: { min: min.map(v => Math.round(v * 100) / 100), max: max.map(v => Math.round(v * 100) / 100) },
  };
  cache.set(id, spec);
  return spec;
}
