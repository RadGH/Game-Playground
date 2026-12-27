// Eugene Drive — the baked map's format, shared by the bake (tools/bake.mjs), the game and the tests. Pure.
//
// Local metres: x east, z SOUTH (north is −z), y up; the origin is 5th Ave & Pearl St.
// data/world.json        the index: area, chunk grid, names, places, exits, the overview roads, the spawn
// data/height16.bin      the ground, Int16 decimetres on a 16 m grid (rows north → south)
// data/land16.bin        what covers the ground, one LAND class per 16 m cell
// data/chunks/cI_J.json  one 512 m square: roads, rail, buildings, signals, water levels (8 m)
export const CHUNK = 512;
export const HSTEP = 16;
export const WSTEP = 8;
export const WN = CHUNK / WSTEP;          // water cells across a chunk

/** What covers the ground (the land raster). Colours are the far view's and the map's. */
export const LAND = [
  { id: 'grass', color: '#7f9a5a' },        // 0 the default: lawns, verges, open ground
  { id: 'water', color: '#3f6f86' },        // 1
  { id: 'park', color: '#6f9a4e' },         // 2
  { id: 'forest', color: '#3f6136' },       // 3
  { id: 'farmland', color: '#a8a061' },     // 4
  { id: 'meadow', color: '#93a25c' },       // 5
  { id: 'commercial', color: '#a69e94' },   // 6
  { id: 'industrial', color: '#9b958c' },   // 7
  { id: 'residential', color: '#86965f' },  // 8
  { id: 'golf', color: '#78a854' },         // 9
  { id: 'parking', color: '#7c7b78' },      // 10
  { id: 'pitch', color: '#6fa04a' },        // 11
  { id: 'orchard', color: '#7c9447' },      // 12
  { id: 'wetland', color: '#62805a' },      // 13
  { id: 'campus', color: '#8a9a66' },       // 14
  { id: 'airfield', color: '#8f8f7f' },     // 15
  { id: 'cemetery', color: '#6f8c56' },     // 16
  { id: 'scrub', color: '#7a8650' },        // 17
  { id: 'bare', color: '#a49a86' },         // 18
];
export const LAND_ID = Object.fromEntries(LAND.map((l, i) => [l.id, i]));

/** Building uses (the facade family a building gets). */
export const USES = ['house', 'apartments', 'shop', 'office', 'industrial', 'civic', 'school', 'church', 'garage', 'shed', 'tower', 'farm', 'hotel', 'hospital', 'stadium', 'roof'];
export const USE_ID = Object.fromEntries(USES.map((u, i) => [u, i]));

export const chunkKey = (i, j) => `${i}_${j}`;
/** Squares are centred on the origin (5th & Pearl sits in the middle of square 0_0, never on a border). */
export const ORG = -CHUNK / 2;
export const sqX0 = i => i * CHUNK + ORG;
export const chunkOf = (x, z) => [Math.floor((x - ORG) / CHUNK), Math.floor((z - ORG) / CHUNK)];

/** Integer polyline (decimetres, delta coded, `dims` numbers a point) → [[…], …] in metres, offset by (ox, oz). */
export function decodeLine(p, dims = 2, ox = 0, oz = 0) {
  const out = [];
  const acc = new Array(dims).fill(0);
  for (let i = 0; i + dims <= p.length; i += dims) {
    const pt = new Array(dims);
    for (let d = 0; d < dims; d++) { acc[d] += p[i + d]; pt[d] = acc[d] / 10; }
    pt[0] += ox; pt[1] += oz;
    out.push(pt);
  }
  return out;
}
export function encodeLine(pts, dims = 2, ox = 0, oz = 0) {
  const out = [], prev = new Array(dims).fill(0);
  for (const p of pts) for (let d = 0; d < dims; d++) { const v = Math.round(((d === 0 ? p[0] - ox : d === 1 ? p[1] - oz : p[d])) * 10); out.push(v - prev[d]); prev[d] = v; }
  return out;
}
/** Run-length code: [count, value, count, value…]. */
export function rle(arr) { const out = []; let i = 0; while (i < arr.length) { let j = i; while (j + 1 < arr.length && arr[j + 1] === arr[i]) j++; out.push(j - i + 1, arr[i]); i = j + 1; } return out; }
export function unrle(r, n) { const out = new Int16Array(n); let k = 0; for (let i = 0; i < r.length; i += 2) for (let c = 0; c < r[i]; c++) out[k++] = r[i + 1]; return out; }

/** The ground grid (height16.bin) as a function: bilinear, metres. */
export function heightSampler(info, data) {
  const { x0, z0, w, h, step } = info;
  const at = (i, j) => data[Math.max(0, Math.min(h - 1, j)) * w + Math.max(0, Math.min(w - 1, i))] / 10;
  return (x, z) => {
    const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  };
}
/** The land raster as a lookup: the class at (x, z). */
export function landSampler(info, data) {
  const { x0, z0, w, h, step } = info;
  return (x, z) => { const i = Math.floor((x - x0) / step), j = Math.floor((z - z0) / step); return i < 0 || j < 0 || i >= w || j >= h ? 0 : data[j * w + i]; };
}

/** A map ref ("I 5", "OR 126;OR 569") → the route a shield shows ("I-5", "OR-126"), or null. */
export const routeOf = ref => { const m = /^([A-Z]+)[ -]?(\d+[A-Z]?)/.exec(String(ref || '').split(';')[0].trim()); return m ? m[1] + '-' + m[2] : null; };
/** A decoded chunk (plain data, no three.js). */
export function decodeChunk(raw, world) {
  const ox = sqX0(raw.i), oz = sqX0(raw.j), kinds = world.kinds, names = world.names;
  const roads = (raw.roads || []).map(r => {
    const P = decodeLine(r.p, 3, ox, oz);
    return { kind: kinds[r.k], lanes: r.l ?? null, name: names[r.n] || '', ref: r.r != null ? names[r.r] : '', route: routeOf(r.r != null ? names[r.r] : ''), bridge: !!(r.f & 1), tunnel: !!(r.f & 2), path: kinds[r.k] === 'path', id: r.id, pts: P.map(q => [q[0], q[1]]), ys: P.map(q => q[2]) };
  });
  const rail = (raw.rail || []).map(r => { const P = decodeLine(r.p, 3, ox, oz); return { bridge: !!(r.f & 1), tunnel: !!(r.f & 2), yard: !!(r.f & 4), pts: P.map(q => [q[0], q[1]]), ys: P.map(q => q[2]) }; });
  const buildings = (raw.bld || []).map(b => ({ use: USES[b[0]], height: b[1] / 10, levels: b[2], name: b[3] != null && b[3] >= 0 ? names[b[3]] : '', ring: decodeLine(b.slice(4), 2, ox, oz) }));
  let water = null;
  if (raw.water) water = unrle(raw.water, (WN + 1) * (WN + 1));
  const pts = k => (raw.nodes?.[k] || []).map(p => [p[0] / 10 + ox, p[1] / 10 + oz]);
  return { i: raw.i, j: raw.j, x0: ox, z0: oz, roads, rail, buildings, water, signals: pts('sig'), stops: pts('stop'), allStops: pts('all'), crossings: pts('xing'), trees: raw.trees ? decodeLine(raw.trees, 2, ox, oz) : [] };
}
/** Water level (metres) at a point of a decoded chunk, or null where dry (bilinear over the 8 m cells). */
export function waterIn(chunk, x, z) {
  if (!chunk?.water) return null;
  const fx = (x - chunk.x0) / WSTEP, fz = (z - chunk.z0) / WSTEP, i = Math.round(fx), j = Math.round(fz);
  if (i < 0 || j < 0 || i > WN || j > WN) return null;
  const v = chunk.water[j * (WN + 1) + i];
  return v ? v / 10 : null;
}
