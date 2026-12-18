// Vehicle Kit — a model's facts without three.js: sockets, wheels, size, parts and triangle counts. The tests, the review
// page's side panel and a game's data checks read this; nothing here draws.
//
//   modelSpec(id) → { id, implement, dims, sockets, wheels, movers, parts: [{ name, hint, tris }],
//                     tris: { body, wheels, movers, total }, hints: [materials used], bounds: { min, max },
//                     marks: { name: { at, on?, about, tris } }, shellOf?, gait, hover, crewless }
// R9: gait = how a walking machine's legs move ({ legs, stride, lift, bob, duty, cycle = metres per stride cycle });
// hover = the gap under a hover machine (m); crewless = no seats (war machines); sockets.muzzles = [{ at, on, dir }].
// H7: marks = the module marks (optional parts a game shows when a module is fitted; 'at' = where the part sits, e.g.
// the drone's pad); shellOf = the model whose seats, wheels and size this one keeps exactly (a near-future shell).
// Sockets, wheels and moving parts are the kit's contract (data/contract.json, kept exactly when the art was rebuilt
// in K2); parts, triangles and bounds come from the painted models (models/vehicles.json — the real meshes).
async function load(rel, bin = false) {
  const url = new URL(rel, import.meta.url);
  if (typeof process !== 'undefined' && process.versions?.node && url.protocol === 'file:') {
    const { readFileSync } = await import('node:fs'); const b = readFileSync(url);
    return bin ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : JSON.parse(b.toString('utf8'));
  }
  const r = await fetch(url); return bin ? new Uint8Array(await r.arrayBuffer()) : r.json();
}
export const CONTRACT = await load('../data/contract.json');
export const PACK = await load('../models/vehicles.json');
export const BIN = await load('../models/vehicles.bin', true);

const r2 = v => Math.round(v * 1000) / 1000;   // millimetres
const cache = new Map();
export function modelSpec(id) {
  if (cache.has(id)) return cache.get(id);
  const C = CONTRACT[id], P = PACK.models[id];
  if (!C || !P) throw new Error(`Vehicle Kit: no model "${id}"`);
  const parts = P.pieces.body.parts;
  const hints = [...new Set(Object.values(P.pieces).flatMap(p => p.parts.map(q => q.hint)))];
  const spec = {
    id, implement: C.implement, dims: C.dims, sockets: C.sockets, wheels: C.wheels, movers: C.movers, parts,
    gait: C.gait ? { ...C.gait, cycle: C.gait.stride / C.gait.duty } : null, hover: C.hover || 0, crewless: !!C.crewless,   // R9
    tris: { ...P.tris }, hints, tile: P.tile, shellOf: C.shellOf || null,
    marks: Object.fromEntries((P.marks || []).map(m => [m.mark, { ...(C.marks?.[m.mark] || {}), on: m.on || null, tris: m.tris }])),
    bounds: { min: P.box.min.map(r2), max: P.box.max.map(r2) },
  };
  cache.set(id, spec);
  return spec;
}
