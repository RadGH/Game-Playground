// Eugene Drive — bake the fetched map data (tools/fetch.mjs → .scratch/) into the committed files under data/.
//   node prototypes/eugene/tools/bake.mjs
// Writes data/world.json, data/height16.bin, data/land16.bin, data/map.json, data/chunks/c*.json, data/bake-report.json,
// and refreshes the bake's own entries in data/roadmap.json (entries found by a look keep their place and status).
// Road kinds, lanes and heights come from Road Kit's map import (roadkit/js/osm.js: kindFromTags, solveHeights).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AREA, ORIGIN, toLocal, toLatLon, TERRAIN_ZOOM } from './area.mjs';
import { decodePng } from './png.mjs';
import { terrainTiles } from './fetch.mjs';
import { CHUNK, HSTEP, WSTEP, WN, LAND, LAND_ID, USE_ID, chunkKey, chunkOf, sqX0, ORG, encodeLine, rle } from '../js/world/format.js';
import { kindFromTags, solveHeights } from '../../../roadkit/js/osm.js';
import { section } from '../../../roadkit/js/kinds.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, '.scratch');
const OUT = join(ROOT, 'data');
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const report = { made: new Date().toISOString().slice(0, 10), counts: {}, chunks: {} };

// ------------------------------------------------------------------------------------------- the frame
const corners = [[AREA.south, AREA.west], [AREA.south, AREA.east], [AREA.north, AREA.west], [AREA.north, AREA.east]].map(([a, b]) => toLocal(a, b));
const minX = Math.min(...corners.map(c => c[0])), maxX = Math.max(...corners.map(c => c[0]));
const minZ = Math.min(...corners.map(c => c[1])), maxZ = Math.max(...corners.map(c => c[1]));
const HX0 = Math.floor(minX / HSTEP) * HSTEP, HZ0 = Math.floor(minZ / HSTEP) * HSTEP;
const HW = Math.ceil((maxX - HX0) / HSTEP) + 1, HH = Math.ceil((maxZ - HZ0) / HSTEP) + 1;
const inArea = (x, z) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;

// ------------------------------------------------------------------------------------------- terrain
const tiles = new Map();
for (const t of terrainTiles()) {
  const png = decodePng(readFileSync(join(RAW, 'terrain', `${t.z}-${t.x}-${t.y}.png`)));
  const h = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) { const k = i * png.channels; h[i] = png.data[k] * 256 + png.data[k + 1] + png.data[k + 2] / 256 - 32768; }
  tiles.set(t.x + ',' + t.y, h);
}
const NZ = 2 ** TERRAIN_ZOOM * 256;
function demAt(lat, lon) {
  const r = lat * Math.PI / 180;
  const gx = (lon + 180) / 360 * NZ - 0.5, gy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * NZ - 0.5;
  const px = Math.floor(gx), py = Math.floor(gy), tx = gx - px, ty = gy - py;
  const at = (x, y) => { const t = tiles.get(Math.floor(x / 256) + ',' + Math.floor(y / 256)); return t ? t[(y & 255) * 256 + (x & 255)] : 120; };
  return (at(px, py) * (1 - tx) + at(px + 1, py) * tx) * (1 - ty) + (at(px, py + 1) * (1 - tx) + at(px + 1, py + 1) * tx) * ty;
}
const dem = (x, z) => { const [la, lo] = toLatLon(x, z); return demAt(la, lo); };
const ground = new Float32Array(HW * HH);
for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
  // a 2 × 2 average inside the cell: the elevation data is 7 m, the grid 16 m
  const x = HX0 + i * HSTEP, z = HZ0 + j * HSTEP;
  ground[j * HW + i] = (dem(x - 4, z - 4) + dem(x + 4, z - 4) + dem(x - 4, z + 4) + dem(x + 4, z + 4)) / 4;
}
const groundAt = (x, z) => {
  const fx = (x - HX0) / HSTEP, fz = (z - HZ0) / HSTEP, i = Math.max(0, Math.min(HW - 2, Math.floor(fx))), j = Math.max(0, Math.min(HH - 2, Math.floor(fz))), tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j));
  const g = (a, b) => ground[b * HW + a];
  return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - tz) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * tz;
};
log('terrain', tiles.size, 'tiles →', HW, '×', HH, 'at', HSTEP, 'm');

// ------------------------------------------------------------------------------------------- OSM
function load(prefix) {
  const seen = new Map();
  const files = readdirSync(join(RAW, 'osm')).filter(f => f.startsWith(prefix));
  if (!files.length) console.warn('no cached data for', prefix, '(run tools/fetch.mjs)');
  for (const f of files) for (const e of JSON.parse(readFileSync(join(RAW, 'osm', f), 'utf8')).elements) seen.set(e.type + e.id, e);
  return [...seen.values()];
}
const roadsRaw = load('roads-'), nodesRaw = load('nodes'), railRaw = load('rail'), waterRaw = load('water-'), landRaw = load('land-'), bldRaw = load('buildings-');
report.counts.osm = { roads: roadsRaw.length, nodes: nodesRaw.length, rail: railRaw.length, water: waterRaw.length, land: landRaw.length, buildings: bldRaw.length };
log('osm', JSON.stringify(report.counts.osm));
const geomLocal = g => g.map(p => toLocal(p.lat, p.lon));

/** Closed rings of a way or a multipolygon relation (outer and inner alike: filled even-odd). */
function ringsOf(e) {
  if (e.type === 'way') { const g = e.geometry || []; return g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon ? [geomLocal(g)] : []; }
  const segs = (e.members || []).filter(m => m.type === 'way' && m.geometry && m.geometry.length >= 2).map(m => m.geometry.map(p => [p.lat, p.lon]));
  const rings = [];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (segs.length) {
    let ring = segs.shift();
    for (let guard = 0; guard < 2000 && !same(ring[0], ring[ring.length - 1]); guard++) {
      const k = segs.findIndex(s => same(s[0], ring[ring.length - 1]) || same(s[s.length - 1], ring[ring.length - 1]));
      if (k < 0) break;
      const s = segs.splice(k, 1)[0];
      ring = ring.concat(same(s[0], ring[ring.length - 1]) ? s.slice(1) : s.slice().reverse().slice(1));
    }
    if (ring.length >= 4) rings.push(ring.map(([a, b]) => toLocal(a, b)));
  }
  return rings;
}
/** Even-odd fill of rings into a raster (cell centres). */
function fill(grid, W, H, x0, z0, step, rings, value, test = null) {
  let zMin = Infinity, zMax = -Infinity;
  for (const r of rings) for (const p of r) { zMin = Math.min(zMin, p[1]); zMax = Math.max(zMax, p[1]); }
  const j0 = Math.max(0, Math.ceil((zMin - z0) / step - 0.5)), j1 = Math.min(H - 1, Math.floor((zMax - z0) / step - 0.5));
  const xs = [];
  for (let j = j0; j <= j1; j++) {
    const z = z0 + (j + 0.5) * step;
    xs.length = 0;
    for (const r of rings) for (let k = 0, m = r.length - 1; k < r.length; m = k++) { const a = r[k], b = r[m]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / step - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / step - 0.5));
      for (let i = i0; i <= i1; i++) if (!test || test(grid[j * W + i])) grid[j * W + i] = value;
    }
  }
}

// ------------------------------------------------------------------------------------------- water (8 m) and land (16 m)
const WX0 = HX0, WZ0 = HZ0, WW = Math.ceil((maxX - WX0) / WSTEP) + 2, WH = Math.ceil((maxZ - WZ0) / WSTEP) + 2;
const wet = new Uint8Array(WW * WH);
const isWater = t => t.natural === 'water' || t.waterway === 'riverbank' || t.water;
let waterPolys = 0;
for (const e of waterRaw) { if (!e.tags || !isWater(e.tags) || e.tags.intermittent === 'yes') continue; const rings = ringsOf(e); if (rings.length) { fill(wet, WW, WH, WX0, WZ0, WSTEP, rings, 1); waterPolys++; } }
// small streams and canals mapped only as lines: a channel a few metres wide
const streams = [];
for (const e of waterRaw) {
  const t = e.tags || {};
  if (e.type !== 'way' || !/^(river|stream|canal|ditch|drain)$/.test(t.waterway || '') || t.tunnel === 'culvert' || t.tunnel === 'yes') continue;
  const w = t.waterway === 'river' ? 14 : t.waterway === 'canal' ? 8 : t.waterway === 'stream' ? 4 : 3;
  const pts = geomLocal(e.geometry || []);
  streams.push({ pts, w, name: t.name || '' });
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2);
    for (let s = 0; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; const r = w / 2;
      for (let dz = -r; dz <= r; dz += WSTEP / 2) for (let dx = -r; dx <= r; dx += WSTEP / 2) { if (dx * dx + dz * dz > r * r) continue; const i = Math.round((x + dx - WX0) / WSTEP - 0.5), j = Math.round((z + dz - WZ0) / WSTEP - 0.5); if (i >= 0 && j >= 0 && i < WW && j < WH) wet[j * WW + i] = 1; } }
  }
}
// distance to the shore (chamfer, metres) and the water level: the elevation data over water is flattened to the
// surface; the lowest nearby water reading, smoothed along the water
const dist = new Float32Array(WW * WH).fill(0);
for (let k = 0; k < wet.length; k++) dist[k] = wet[k] ? 1e9 : 0;
for (let pass = 0; pass < 2; pass++) for (let jj = 0; jj < WH; jj++) for (let ii = 0; ii < WW; ii++) {
  const i = pass ? WW - 1 - ii : ii, j = pass ? WH - 1 - jj : jj, k = j * WW + i; if (!wet[k]) continue;
  const d = pass ? 1 : -1;
  for (const [di, dj, c] of [[d, 0, WSTEP], [0, d, WSTEP], [d, d, WSTEP * 1.414], [-d, d, WSTEP * 1.414]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= WW || b >= WH) continue; dist[k] = Math.min(dist[k], dist[b * WW + a] + c); }
}
const level = new Float32Array(WW * WH).fill(NaN);
for (let j = 0; j < WH; j++) for (let i = 0; i < WW; i++) if (wet[j * WW + i]) level[j * WW + i] = groundAt(WX0 + (i + 0.5) * WSTEP, WZ0 + (j + 0.5) * WSTEP);
// the elevation data over a river is not always flattened to the surface (banks, bars and islands inside the mapped
// water read high): the lowest reading within 56 m along the water (a min over wet cells, rows then columns), then a
// soft average along the water so neighbouring points agree (rivers fall ~1 m a km here)
{
  const R = 7, tmp = new Float32Array(WW * WH).fill(NaN);
  for (let j = 0; j < WH; j++) for (let i = 0; i < WW; i++) { if (!wet[j * WW + i]) continue; let m = Infinity; for (let a = Math.max(0, i - R); a <= Math.min(WW - 1, i + R); a++) { const v = level[j * WW + a]; if (v < m) m = v; } tmp[j * WW + i] = m; }
  for (let j = 0; j < WH; j++) for (let i = 0; i < WW; i++) { if (!wet[j * WW + i]) continue; let m = Infinity; for (let b = Math.max(0, j - R); b <= Math.min(WH - 1, j + R); b++) { const v = tmp[b * WW + i]; if (v < m) m = v; } level[j * WW + i] = m; }
  for (let pass = 0; pass < 2; pass++) {
    const src = Float32Array.from(level), A = 3;
    for (let j = 0; j < WH; j++) for (let i = 0; i < WW; i++) {
      if (!wet[j * WW + i]) continue;
      let s = 0, n = 0;
      for (let b = -A; b <= A; b++) for (let a = -A; a <= A; a++) { const v = src[(j + b) * WW + i + a]; if (Number.isFinite(v)) { s += v; n++; } }
      level[j * WW + i] = s / n;
    }
  }
}
const waterAt = (x, z) => { const i = Math.floor((x - WX0) / WSTEP), j = Math.floor((z - WZ0) / WSTEP); if (i < 0 || j < 0 || i >= WW || j >= WH) return false; const k = j * WW + i; return wet[k] ? level[k] : false; };
const depthAt = k => Math.min(4.5, 0.5 + dist[k] * 0.14);
log('water', waterPolys, 'polygons,', streams.length, 'streams,', wet.reduce((a, b) => a + b, 0), 'wet cells');

const land = new Uint8Array(HW * HH);
const landRings = (sel, value) => { for (const e of landRaw) { const t = e.tags || {}; if (sel(t)) { const r = ringsOf(e); if (r.length) fill(land, HW, HH, HX0 - HSTEP / 2, HZ0 - HSTEP / 2, HSTEP, r, value); } } };
landRings(t => t.landuse === 'residential', LAND_ID.residential);
landRings(t => /^(commercial|retail)$/.test(t.landuse), LAND_ID.commercial);
landRings(t => /^(industrial|railway|military|depot|port)$/.test(t.landuse), LAND_ID.industrial);
landRings(t => /^(farmland|farmyard|animal_keeping|greenhouse_horticulture)$/.test(t.landuse), LAND_ID.farmland);
landRings(t => /^(meadow|grass|village_green|recreation_ground|flowerbed|plant_nursery)$/.test(t.landuse), LAND_ID.meadow);
landRings(t => /^(orchard|vineyard)$/.test(t.landuse), LAND_ID.orchard);
landRings(t => /^(quarry|construction|brownfield|landfill)$/.test(t.landuse), LAND_ID.bare);
landRings(t => /^(education|religious)$/.test(t.landuse) || /^(university|college|school|hospital)$/.test(t.amenity), LAND_ID.campus);
landRings(t => t.landuse === 'cemetery', LAND_ID.cemetery);
landRings(t => /^(park|nature_reserve|playground)$/.test(t.leisure), LAND_ID.park);
landRings(t => t.leisure === 'golf_course', LAND_ID.golf);
landRings(t => t.landuse === 'forest' || t.natural === 'wood', LAND_ID.forest);
landRings(t => /^(scrub|heath)$/.test(t.natural), LAND_ID.scrub);
landRings(t => t.natural === 'grassland', LAND_ID.meadow);
landRings(t => /^(pitch|track|stadium)$/.test(t.leisure), LAND_ID.pitch);
landRings(t => t.amenity === 'parking', LAND_ID.parking);
landRings(t => !!t.aeroway, LAND_ID.airfield);
for (const e of waterRaw) if (e.tags?.natural === 'wetland') { const r = ringsOf(e); if (r.length) fill(land, HW, HH, HX0 - HSTEP / 2, HZ0 - HSTEP / 2, HSTEP, r, LAND_ID.wetland); }
// water on the land raster, and the riverbed pressed into the ground grid
for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) {
  const x = HX0 + i * HSTEP, z = HZ0 + j * HSTEP;
  const wi = Math.floor((x - WX0) / WSTEP), wj = Math.floor((z - WZ0) / WSTEP), k = wj * WW + wi;
  if (wi >= 0 && wj >= 0 && wi < WW && wj < WH && wet[k]) { land[j * HW + i] = LAND_ID.water; ground[j * HW + i] = Math.min(ground[j * HW + i], level[k] - depthAt(k)); }
}

// ------------------------------------------------------------------------------------------- buildings → urban density
const bldList = [];
for (const e of bldRaw) {
  if (e.type !== 'way' || !e.tags?.building) continue;
  const rings = ringsOf(e); if (!rings.length) continue;
  let ring = rings[0];
  ring = ring.slice(0, -1);
  // drop near-duplicate and straight-through points
  const keep = [];
  for (let k = 0; k < ring.length; k++) {
    const a = keep[keep.length - 1] || ring[ring.length - 1], b = ring[k], c = ring[(k + 1) % ring.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.4 || Math.abs(cross) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1) < 0.15) continue;
    keep.push(b);
  }
  if (keep.length < 3) continue;
  let area = 0, cx = 0, cz = 0;
  for (let k = 0; k < keep.length; k++) { const a = keep[k], b = keep[(k + 1) % keep.length], c = a[0] * b[1] - b[0] * a[1]; area += c; cx += (a[0] + b[0]) * c; cz += (a[1] + b[1]) * c; }
  area /= 2; if (Math.abs(area) < 6) continue;
  cx /= 6 * area; cz /= 6 * area;
  if (area < 0) keep.reverse();                     // counter-clockwise in x/z (seen from above with z south)
  if (!inArea(cx, cz)) continue;
  bldList.push({ tags: e.tags, ring: keep, area: Math.abs(area), cx, cz, id: e.id });
}
// the same outline mapped twice (a building and its part, an old and a new import): keep one, or the walls fight
{ const seen = new Map(); let dup = 0; for (let k = bldList.length - 1; k >= 0; k--) { const b = bldList[k], key = Math.round(b.cx) + ',' + Math.round(b.cz); const o = seen.get(key); if (o && Math.abs(o.area - b.area) < o.area * 0.15) { bldList.splice(k, 1); dup++; } else seen.set(key, b); } report.counts.duplicateBuildings = dup; }
// a building drawn inside a bigger one (a part mapped as its own building): walls on the same line fight, so only the
// bigger one stands; it takes the taller height of the two
{ const G = new Map(), C = 64, key = (i, j) => i * 100003 + j; bldList.forEach((b, k) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of b.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } b.box = [x0, z0, x1, z1]; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const q = key(i, j); if (!G.has(q)) G.set(q, []); G.get(q).push(k); } });
  const inside = (ring, x, z) => { let s = false; for (let a = 0, c = ring.length - 1; a < ring.length; c = a++) { const p = ring[a], q = ring[c]; if ((p[1] > z) !== (q[1] > z) && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) s = !s; } return s; };
  const drop = new Set();
  bldList.forEach((b, k) => { for (const o of G.get(key(Math.floor(b.cx / C), Math.floor(b.cz / C))) || []) { if (o === k || drop.has(o)) continue; const B = bldList[o]; if (B.area <= b.area * 1.05) continue; if (b.cx < B.box[0] || b.cx > B.box[2] || b.cz < B.box[1] || b.cz > B.box[3]) continue; if (inside(B.ring, b.cx, b.cz)) { drop.add(k); const lv = parseFloat(b.tags['building:levels']) || 0; if (lv > (parseFloat(B.tags['building:levels']) || 0)) B.tags = { ...B.tags, 'building:levels': String(lv) }; break; } } });
  report.counts.buildingsInsideOthers = drop.size;
  for (let k = bldList.length - 1; k >= 0; k--) if (drop.has(k)) bldList.splice(k, 1); }
const UC = 256, ucW = Math.ceil((maxX - minX) / UC) + 2, ucH = Math.ceil((maxZ - minZ) / UC) + 2;
const ucount = new Uint16Array(ucW * ucH);
for (const b of bldList) { const i = Math.floor((b.cx - minX) / UC), j = Math.floor((b.cz - minZ) / UC); ucount[j * ucW + i]++; }
const landAt = (x, z) => { const i = Math.round((x - HX0) / HSTEP), j = Math.round((z - HZ0) / HSTEP); return i < 0 || j < 0 || i >= HW || j >= HH ? 0 : land[j * HW + i]; };
function urbanAt(x, z) {
  const i = Math.floor((x - minX) / UC), j = Math.floor((z - minZ) / UC);
  let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = (j + b) * ucW + i + a; if (q >= 0 && q < ucount.length) n += ucount[q]; }
  const L = landAt(x, z);
  return n >= 14 || L === LAND_ID.residential || L === LAND_ID.commercial || L === LAND_ID.industrial || L === LAND_ID.campus;
}
log('buildings', bldList.length);
// open country the map leaves blank (most of the valley between Eugene and Veneta is fields): farmland, so the fields
// read as fields (their colour, the wild ground cover, no park trees)
{ let n = 0; for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) { const k = j * HW + i; if (land[k] !== 0) continue; const x = HX0 + i * HSTEP, z = HZ0 + j * HSTEP; if (!urbanAt(x, z)) { land[k] = LAND_ID.farmland; n++; } } report.counts.fieldsFromBlank = n; }

// ------------------------------------------------------------------------------------------- roads
const roadWays = roadsRaw.filter(e => e.type === 'way' && e.geometry?.length >= 2 && e.tags?.highway);
// divided roads: a one-way way with a same-named one-way way running the other way within 45 m
const byName = new Map();
for (const e of roadWays) { const t = e.tags; if (t.name && (t.oneway === 'yes' || t.oneway === '-1') && /^(trunk|primary|secondary|tertiary)$/.test(t.highway)) { if (!byName.has(t.name)) byName.set(t.name, []); byName.get(t.name).push({ e, pts: geomLocal(e.geometry), rev: t.oneway === '-1' }); } }
const divided = new Set();
for (const list of byName.values()) for (const A of list) {
  const m = A.pts[Math.floor(A.pts.length / 2)], k = Math.max(1, Math.floor(A.pts.length / 2)), hA = Math.atan2(A.pts[k][1] - A.pts[k - 1][1], A.pts[k][0] - A.pts[k - 1][0]) + (A.rev ? Math.PI : 0);
  for (const B of list) {
    if (B === A) continue;
    for (let q = 1; q < B.pts.length; q++) {
      const [ax, az] = B.pts[q - 1], [bx, bz] = B.pts[q], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((m[0] - ax) * dx + (m[1] - az) * dz) / L2));
      if (Math.hypot(ax + dx * t - m[0], az + dz * t - m[1]) > 45) continue;
      const hB = Math.atan2(dz, dx) + (B.rev ? Math.PI : 0);
      if (Math.cos(hA - hB) < -0.6) { divided.add(A.e.id); break; }
    }
    if (divided.has(A.e.id)) break;
  }
}
const names = [''], nameIx = new Map([['', 0]]);
const nameOf = s => { if (!s) return 0; if (!nameIx.has(s)) { nameIx.set(s, names.length); names.push(s); } return nameIx.get(s); };
const kinds = [], kindIx = new Map();
const kindNo = k => { if (!kindIx.has(k)) { kindIx.set(k, kinds.length); kinds.push(k); } return kindIx.get(k); };
const findings = [];      // the bake's roadmap entries
const lanesGuessed = new Map();
const roads = [];
for (const e of roadWays) {
  const pts = geomLocal(e.geometry);
  const mid = pts[Math.floor(pts.length / 2)];
  const urban = urbanAt(mid[0], mid[1]);
  const k = kindFromTags(e.tags, { urban, divided: divided.has(e.id) });
  if (!k) continue;
  if (k.oneway < 0) pts.reverse();
  if (!e.tags.lanes && /^(primary|secondary|trunk)$/.test(e.tags.highway) && e.tags.name) { const g = lanesGuessed.get(e.tags.name) || { n: 0, at: mid, hw: e.tags.highway, kind: k.kind }; g.n++; lanesGuessed.set(e.tags.name, g); }
  roads.push({ id: e.id, pts, ...k, tags: e.tags, layer: k.layer, roundabout: e.tags.junction === 'roundabout' });
}
// paths: split where they meet a road and pulled back off the road by its half width (they never cut across a road surface)
const roadVerts = new Map();
for (const r of roads) if (!r.path) for (const p of r.pts) { const key = Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20); const half = section(r.kind, r.lanes).half; roadVerts.set(key, Math.max(roadVerts.get(key) || 0, half)); }
const pathsOut = [];
for (const r of roads.filter(r => r.path)) {
  let cur = [r.pts[0]];
  const pieces = [];
  for (let i = 1; i < r.pts.length; i++) {
    cur.push(r.pts[i]);
    const key = Math.round(r.pts[i][0] * 20) + ',' + Math.round(r.pts[i][1] * 20);
    if (roadVerts.has(key) && i < r.pts.length - 1) { pieces.push(cur); cur = [r.pts[i]]; }
  }
  pieces.push(cur);
  for (let P of pieces) {
    for (const end of [0, 1]) {
      const p = end ? P[P.length - 1] : P[0], key = Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20);
      const half = roadVerts.get(key); if (half == null) continue;
      let cut = half + 0.8;
      const seq = end ? P.slice().reverse() : P.slice();
      while (seq.length >= 2) { const d = Math.hypot(seq[1][0] - seq[0][0], seq[1][1] - seq[0][1]); if (d > cut) { const f = cut / d; seq[0] = [seq[0][0] + (seq[1][0] - seq[0][0]) * f, seq[0][1] + (seq[1][1] - seq[0][1]) * f]; break; } cut -= d; seq.shift(); }
      P = end ? seq.reverse() : seq;
    }
    let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (P.length >= 2 && L > 4) pathsOut.push({ ...r, pts: P });
  }
}
const allRoads = roads.filter(r => !r.path).concat(pathsOut);
// rail
const rails = [];
for (const e of railRaw) {
  if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
  const t = e.tags || {};
  rails.push({ id: e.id, pts: geomLocal(e.geometry), rail: true, kind: 'rail', bridge: t.bridge === 'yes' || t.bridge === 'viaduct', tunnel: t.tunnel === 'yes', layer: parseFloat(t.layer) || 0, yard: /^(spur|siding|yard)$/.test(t.railway) || /^(spur|siding|yard)$/.test(t.service || ''), name: t.name || '' });
}
log('roads', allRoads.length, '(paths', pathsOut.length + ')', 'rail', rails.length, 'divided ways', divided.size);
// heights for everything at once (overpasses lift over what they cross, approaches spread at the grade)
const crossReport = [];
const lines = [...allRoads, ...rails];
const H = solveHeights(lines, { groundAt, waterAt, report: crossReport });
lines.forEach((l, i) => { l.ys = H[i]; });
log('heights solved:', crossReport.length, 'crossings between levels');

// ------------------------------------------------------------------------------------------- points
const pt = e => toLocal(e.lat, e.lon);
const signals = [], stops = [], allStops = [], xings = [], exits = [], places = [];
for (const e of nodesRaw) {
  if (e.type !== 'node') continue;
  const t = e.tags || {}, p = pt(e);
  if (!inArea(p[0], p[1])) continue;
  if (t.highway === 'traffic_signals') signals.push(p);
  else if (t.highway === 'stop') (t.stop === 'all' ? allStops : stops).push(p);
  else if (t.railway === 'level_crossing') xings.push(p);
  if (t.highway === 'motorway_junction') exits.push({ x: +p[0].toFixed(1), z: +p[1].toFixed(1), ref: t.ref || '', name: t.name || t['exit_to'] || '' });
  if (t.place || t.natural === 'peak' || t.amenity || t.leisure || t.shop) places.push({ name: t.name || '', kind: t.place || (t.natural === 'peak' ? 'peak' : t.amenity || t.leisure || t.shop), x: +p[0].toFixed(1), z: +p[1].toFixed(1), ele: t.ele ? +t.ele : undefined });
}
// an exit's signed destinations: the destination tag of the ramp that leaves the freeway there (two lines at most)
for (const ex of exits) {
  if (ex.name) continue;
  for (const r of roadWays) {
    if (r.tags.highway !== 'motorway_link' || !r.tags.destination) continue;
    const [x0, z0] = toLocal(r.geometry[0].lat, r.geometry[0].lon);
    if (Math.hypot(x0 - ex.x, z0 - ex.z) < 4) { ex.name = r.tags.destination.split(';').slice(0, 2).map(s => s.trim()).join(' / '); break; }
  }
}
// named parks and campuses as places too (for the map and Go there)
for (const e of landRaw) {
  const t = e.tags || {}; if (!t.name || !(t.leisure === 'park' || t.leisure === 'golf_course' || t.amenity === 'university' || t.leisure === 'stadium' || t.landuse === 'retail' && /center|mall/i.test(t.name))) continue;
  const rings = ringsOf(e); if (!rings.length) continue;
  let a = 0, cx = 0, cz = 0; for (const p of rings[0]) { cx += p[0]; cz += p[1]; a++; }
  cx /= a; cz /= a; if (!inArea(cx, cz)) continue;
  let area = 0; const r = rings[0]; for (let k = 0; k < r.length - 1; k++) area += r[k][0] * r[k + 1][1] - r[k + 1][0] * r[k][1];
  if (Math.abs(area / 2) < 8000) continue;
  places.push({ name: t.name, kind: t.leisure || t.amenity || 'retail', x: +cx.toFixed(1), z: +cz.toFixed(1) });
}
// the spawn: where 5th Avenue meets Pearl Street
let spawn = null;
{
  const fifth = allRoads.filter(r => /^(East |West )?5th Avenue$/.test(r.name)), pearl = allRoads.filter(r => r.name === 'Pearl Street');
  const keys = new Map(); for (const r of fifth) for (const p of r.pts) keys.set(Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20), p);
  for (const r of pearl) for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i]; const k = Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20); if (keys.has(k)) { const q = r.pts[Math.min(r.pts.length - 1, i + 1)], o = r.pts[Math.max(0, i - 1)]; spawn = { x: +p[0].toFixed(2), z: +p[1].toFixed(2), y: +r.ys[i].toFixed(2), along: Math.atan2(q[1] - o[1], q[0] - o[0]), street: 'Pearl Street', cross: '5th Avenue' }; break; } }
}
if (!spawn) throw new Error('5th & Pearl not found in the road data');
log('spawn', JSON.stringify(spawn), 'signals', signals.length, 'exits', exits.length, 'places', places.length);

// ------------------------------------------------------------------------------------------- chunks
const chunks = new Map();
const chunkAt = (i, j) => { const k = chunkKey(i, j); if (!chunks.has(k)) chunks.set(k, { i, j, roads: [], rail: [], bld: [], nodes: { sig: [], stop: [], all: [], xing: [] } }); return chunks.get(k); };
/** Cut a polyline (with heights) at every chunk border; each run goes to the chunk it lies in. */
function cutByChunk(pts, ys) {
  const P = [];
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], ya = ys[i - 1], yb = ys[i];
      const ts = [];
      for (const [a, b, o] of [[ax, bx, 0], [az, bz, 1]]) { const lo = Math.min(a, b), hi = Math.max(a, b); for (let g = Math.ceil((lo - ORG) / CHUNK) * CHUNK + ORG; g < hi; g += CHUNK) { const t = (g - a) / (b - a); if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); } }
      ts.sort((a, b) => a - b);
      for (const t of ts) P.push([ax + (bx - ax) * t, az + (bz - az) * t, ya + (yb - ya) * t]);
    }
    P.push([pts[i][0], pts[i][1], ys[i]]);
  }
  const runs = [];
  let cur = null;
  for (let i = 1; i < P.length; i++) {
    const mx = (P[i - 1][0] + P[i][0]) / 2, mz = (P[i - 1][1] + P[i][1]) / 2;
    const [ci, cj] = chunkOf(mx, mz);
    if (!cur || cur.i !== ci || cur.j !== cj) { cur = { i: ci, j: cj, pts: [P[i - 1]] }; runs.push(cur); }
    cur.pts.push(P[i]);
  }
  return runs;
}
for (const r of allRoads) {
  const lanes = Array.isArray(r.lanes) ? r.lanes : r.lanes;
  for (const run of cutByChunk(r.pts, r.ys)) {
    const c = chunkAt(run.i, run.j), ox = sqX0(run.i), oz = sqX0(run.j);
    const o = { k: kindNo(r.kind), n: nameOf(r.name), f: (r.bridge ? 1 : 0) | (r.tunnel ? 2 : 0), p: encodeLine(run.pts, 3, ox, oz) };
    if (lanes != null) o.l = lanes;
    if (r.ref) o.r = nameOf(r.ref);
    c.roads.push(o);
  }
}
for (const r of rails) for (const run of cutByChunk(r.pts, r.ys)) { const c = chunkAt(run.i, run.j); c.rail.push({ f: (r.bridge ? 1 : 0) | (r.tunnel ? 2 : 0) | (r.yard ? 4 : 0), p: encodeLine(run.pts, 3, sqX0(run.i), sqX0(run.j)) }); }
const dm = (v, o) => Math.round((v - o) * 10);
for (const [list, key] of [[signals, 'sig'], [stops, 'stop'], [allStops, 'all'], [xings, 'xing']]) for (const p of list) { const [i, j] = chunkOf(p[0], p[1]); chunkAt(i, j).nodes[key].push([dm(p[0], sqX0(i)), dm(p[1], sqX0(j))]); }

// buildings: a use and a height for each
const hash = n => { let h = n * 2654435761 >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; return (h >>> 0) / 4294967296; };
const downtown = (x, z) => Math.hypot(x + 150, z - 300) < 950;      // the blocks around 5th & Pearl, Broadway, Willamette St
function useOf(b) {
  const t = b.tags, bt = t.building, L = landAt(b.cx, b.cz);
  if (/^(house|detached|residential|bungalow|semidetached_house|terrace|cabin|static_caravan|duplex)$/.test(bt)) return b.area > 900 ? 'apartments' : 'house';
  if (/^(apartments|dormitory)$/.test(bt)) return 'apartments';
  if (/^(garage|garages|carport)$/.test(bt)) return 'garage';
  if (/^(shed|hut|greenhouse|kiosk|toilets|service|storage_tank)$/.test(bt)) return 'shed';
  if (/^(roof|canopy)$/.test(bt)) return 'roof';
  if (/^(commercial|office)$/.test(bt)) return 'office';
  if (/^(retail|supermarket)$/.test(bt)) return 'shop';
  if (/^(industrial|warehouse|manufacture|hangar)$/.test(bt)) return 'industrial';
  if (/^(school|university|college|kindergarten)$/.test(bt)) return 'school';
  if (/^(church|chapel|cathedral|mosque|synagogue|temple)$/.test(bt)) return 'church';
  if (/^(civic|public|government|fire_station|library|townhall|courthouse|museum|train_station|transportation)$/.test(bt)) return 'civic';
  if (/^(hotel)$/.test(bt)) return 'hotel';
  if (/^(hospital)$/.test(bt)) return 'hospital';
  if (/^(stadium|grandstand|sports_centre|sports_hall)$/.test(bt) || t.leisure === 'stadium') return 'stadium';
  if (/^(barn|farm|farm_auxiliary|stable|cowshed|silo)$/.test(bt)) return 'farm';
  if (/^(parking)$/.test(bt)) return 'garage';
  // building=yes: from its size and where it stands
  if (b.area < 45) return 'shed';
  if (downtown(b.cx, b.cz)) return b.area > 500 ? 'office' : 'shop';
  if (L === LAND_ID.industrial) return 'industrial';
  if (L === LAND_ID.commercial) return 'shop';
  if (L === LAND_ID.campus) return 'school';
  if (L === LAND_ID.farmland) return b.area > 250 ? 'farm' : 'house';
  if (b.area < 330) return 'house';
  return b.area > 1500 ? 'industrial' : 'apartments';
}
function heightOf(b, use) {
  const t = b.tags, lv = parseFloat(t['building:levels']), h = parseFloat(t.height);
  const r = hash(b.id);
  let levels = Number.isFinite(lv) && lv > 0 ? Math.round(lv) : null;
  if (levels == null) levels = use === 'house' ? (b.area > 150 && r < 0.45 ? 2 : 1) : use === 'apartments' ? (b.area > 1500 ? 4 : 2 + (r < 0.5 ? 1 : 0)) : use === 'office' ? (downtown(b.cx, b.cz) ? 2 + Math.floor(r * 4) : 2) : use === 'shop' ? (downtown(b.cx, b.cz) && r < 0.5 ? 2 : 1) : use === 'hotel' ? 4 : use === 'hospital' ? 4 : use === 'school' ? (b.area > 3000 ? 3 : 2) : use === 'civic' ? 2 : 1;
  const per = use === 'office' || use === 'civic' || use === 'hospital' ? 3.8 : use === 'industrial' ? 7 : use === 'shop' ? 4.2 : use === 'church' ? 9 : use === 'stadium' ? 14 : use === 'farm' ? 6.5 : use === 'garage' || use === 'shed' ? 2.8 : 3.0;
  let height = Number.isFinite(h) && h > 2 ? h : levels * per + (use === 'house' ? 0 : 0.6);
  if (use === 'roof') height = 4.5;
  return { levels, height: Math.min(130, height) };
}
const useCount = {};
for (const b of bldList) {
  const use = useOf(b), { levels, height } = heightOf(b, use);
  useCount[use] = (useCount[use] || 0) + 1;
  const [i, j] = chunkOf(b.cx, b.cz);
  const nm = -1;            // building names are not shown (generic kit buildings, not copies of the real ones)
  chunkAt(i, j).bld.push([USE_ID[use], Math.round(height * 10), levels, nm, ...encodeLine(b.ring, 2, sqX0(i), sqX0(j))]);
}
report.counts.uses = useCount;
// water levels per chunk (8 m points, decimetres; 0 = dry)
for (const c of chunks.values()) {
  const arr = new Int16Array((WN + 1) * (WN + 1)); let any = false;
  for (let b = 0; b <= WN; b++) for (let a = 0; a <= WN; a++) {
    const x = sqX0(c.i) + a * WSTEP, z = sqX0(c.j) + b * WSTEP;
    const wi = Math.floor((x - WX0) / WSTEP), wj = Math.floor((z - WZ0) / WSTEP); if (wi < 0 || wj < 0 || wi >= WW || wj >= WH) continue;
    // a point is wet when any of its four cells is (so the surface reaches the bank)
    let lv = 0, n = 0;
    for (const [da, db] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const k = (wj + db) * WW + wi + da; if (k >= 0 && k < wet.length && wet[k]) { lv += level[k]; n++; } }
    if (n) { arr[b * (WN + 1) + a] = Math.round(lv / n * 10); any = true; }
  }
  if (any) c.water = rle(Array.from(arr));
}
// water-only chunks (the river through a park with no road) still need a file
for (let j = chunkOf(0, minZ)[1]; j <= chunkOf(0, maxZ)[1]; j++) for (let i = chunkOf(minX, 0)[0]; i <= chunkOf(maxX, 0)[0]; i++) {
  if (chunks.has(chunkKey(i, j))) continue;
  let any = false; for (let b = 0; b <= WN && !any; b += 2) for (let a = 0; a <= WN && !any; a += 2) if (waterAt(sqX0(i) + a * WSTEP, sqX0(j) + b * WSTEP) !== false) any = true;
  if (any) { const c = chunkAt(i, j); const arr = new Int16Array((WN + 1) * (WN + 1)); for (let b = 0; b <= WN; b++) for (let a = 0; a <= WN; a++) { const w = waterAt(sqX0(i) + a * WSTEP, sqX0(j) + b * WSTEP); if (w !== false) arr[b * (WN + 1) + a] = Math.round(w * 10); } c.water = rle(Array.from(arr)); }
}

// ------------------------------------------------------------------------------------------- write
const chunkDir = join(OUT, 'chunks');
if (existsSync(chunkDir)) for (const f of readdirSync(chunkDir)) rmSync(join(chunkDir, f));
mkdirSync(chunkDir, { recursive: true });
let bytes = 0;
const index = {};
for (const c of chunks.values()) {
  const body = { i: c.i, j: c.j, roads: c.roads, rail: c.rail.length ? c.rail : undefined, bld: c.bld.length ? c.bld : undefined, nodes: Object.values(c.nodes).some(l => l.length) ? Object.fromEntries(Object.entries(c.nodes).filter(([, l]) => l.length)) : undefined, water: c.water };
  const s = JSON.stringify(body);
  writeFileSync(join(chunkDir, `c${c.i}_${c.j}.json`), s);
  bytes += s.length;
  index[chunkKey(c.i, c.j)] = [c.roads.length, c.bld.length, c.rail.length, c.water ? 1 : 0];
  report.chunks[chunkKey(c.i, c.j)] = { roads: c.roads.length, buildings: c.bld.length, rail: c.rail.length, water: !!c.water, signals: c.nodes.sig.length, kb: +(s.length / 1024).toFixed(1) };
}
const toI16 = a => { const o = new Int16Array(a.length); for (let k = 0; k < a.length; k++) o[k] = Math.round(a[k] * 10); return Buffer.from(o.buffer); };
writeFileSync(join(OUT, 'height16.bin'), toI16(ground));
writeFileSync(join(OUT, 'land16.bin'), Buffer.from(land.buffer));
// the overview: bigger roads for the far view (with heights), every road for the map (flat, 1 m)
const BIG = new Set(['motorway1', 'freeway', 'ramp', 'carriage', 'avenue', 'highway4', 'rural', 'collector', 'oneway', 'expressway']);
function simplify(P, tol) {
  if (P.length < 3) return P;
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const stack = [[0, P.length - 1]];
  while (stack.length) { const [a, b] = stack.pop(); let best = -1, bd = tol; const [ax, az] = P[a], [bx, bz] = P[b], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1; for (let k = a + 1; k < b; k++) { const d = Math.abs((P[k][0] - ax) * dz - (P[k][1] - az) * dx) / L + (P[k].length > 2 ? Math.abs(P[k][2] - (P[a][2] + (P[b][2] - P[a][2]) * ((k - a) / (b - a)))) * 0.5 : 0); if (d > bd) { bd = d; best = k; } } if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); } }
  return P.filter((p, k) => keep[k]);
}
const overview = allRoads.filter(r => BIG.has(r.kind)).map(r => [kindNo(r.kind), nameOf(r.name), r.bridge ? 1 : 0, encodeLine(simplify(r.pts.map((p, k) => [p[0], p[1], r.ys[k]]), 1.5), 3)]);
const mapRoads = allRoads.map(r => [kindNo(r.kind), nameOf(r.name), encodeLine(simplify(r.pts, 1.2), 2)]);
const mapRail = rails.filter(r => !r.yard).map(r => encodeLine(simplify(r.pts, 2), 2));
writeFileSync(join(OUT, 'map.json'), JSON.stringify({ roads: mapRoads, rail: mapRail }));
const world = {
  format: 'eugene-world/1', made: report.made, attribution: 'Map data © OpenStreetMap contributors (ODbL). Elevation: AWS Terrain Tiles (Mapzen terrarium; USGS 3DEP and others).',
  area: AREA, origin: ORIGIN, bounds: { x0: +minX.toFixed(1), z0: +minZ.toFixed(1), x1: +maxX.toFixed(1), z1: +maxZ.toFixed(1) },
  chunk: CHUNK, height: { file: 'height16.bin', x0: HX0, z0: HZ0, w: HW, h: HH, step: HSTEP }, land: { file: 'land16.bin', x0: HX0 - HSTEP / 2, z0: HZ0 - HSTEP / 2, w: HW, h: HH, step: HSTEP, classes: LAND.map(l => l.id) },
  kinds, names, chunks: index, spawn, places, exits, streams: streams.filter(s => s.name && s.w >= 4).map(s => ({ name: nameOf(s.name), w: s.w, p: encodeLine(simplify(s.pts, 2), 2) })),
  overview, rail: rails.filter(r => !r.yard).map(r => [r.bridge ? 1 : 0, encodeLine(simplify(r.pts.map((p, k) => [p[0], p[1], r.ys[k]]), 1.5), 3)]),
};
writeFileSync(join(OUT, 'world.json'), JSON.stringify(world));

// ------------------------------------------------------------------------------------------- the bake's roadmap entries
const ll = (x, z) => { const [a, b] = toLatLon(x, z); return [+a.toFixed(5), +b.toFixed(5)]; };
const today = report.made;
// interchanges: exits clustered, ramps counted from the map
const linkEnds = allRoads.filter(r => r.kind === 'ramp');
const clusters = [];
for (const ex of exits) { let c = clusters.find(c => Math.hypot(c.x - ex.x, c.z - ex.z) < 900); if (!c) clusters.push(c = { x: ex.x, z: ex.z, refs: [], names: [] }); if (ex.ref) c.refs.push(ex.ref); if (ex.name && !c.names.includes(ex.name)) c.names.push(ex.name); }
for (const c of clusters) {
  const ramps = linkEnds.filter(r => r.pts.some(p => Math.hypot(p[0] - c.x, p[1] - c.z) < 800)).length;
  const label = c.refs.length ? `Exit ${[...new Set(c.refs)].join(' / ')}` : 'Freeway exit';
  findings.push({ id: `bake-exit-${Math.round(c.x)}-${Math.round(c.z)}`, name: label + (c.names[0] ? ` (${c.names[0]})` : ''), category: 'interchange', at: { x: c.x, z: c.z }, latlon: ll(c.x, c.z), what: `Built from the map's own ramp shapes (${ramps} ramp ways within 800 m): the ramps peel off and join at their mapped points, with Road Kit gantries showing the real exit number and, where the map has them, the signed destinations${c.names[0] ? '' : ' (none mapped here: the gantry names the roads the ramp reaches)'}. Still simpler than the real one: no added lane before the exit or after the entrance.`, status: 'open', found: today, by: 'bake' });
}
for (const [name, g] of lanesGuessed) if (g.n >= 3) findings.push({ id: `bake-lanes-${name.replace(/\W+/g, '-').toLowerCase()}`, name, category: 'road-type', at: { x: +g.at[0].toFixed(1), z: +g.at[1].toFixed(1) }, latlon: ll(g.at[0], g.at[1]), what: `The map gives no lane count on ${g.n} parts of ${name} (a ${g.hw} road): drawn as a ${section(g.kind).K.label.toLowerCase()} with the usual lanes.`, status: 'open', found: today, by: 'bake' });
const ringRoads = roads.filter(r => r.roundabout);
for (const r of ringRoads) { const m = r.pts[0]; findings.push({ id: `bake-ring-${r.id}`, name: r.name || 'Roundabout', category: 'interchange', at: { x: +m[0].toFixed(1), z: +m[1].toFixed(1) }, latlon: ll(m[0], m[1]), what: 'A roundabout in the map: drawn as a ring of one-way road with plain junctions, not as Road Kit\'s own roundabout (island, splitters, yield on entry).', status: 'open', found: today, by: 'bake' }); }
const tunnels = allRoads.filter(r => r.tunnel && !r.path);
for (const r of tunnels) { const m = r.pts[Math.floor(r.pts.length / 2)]; findings.push({ id: `bake-tunnel-${r.id}`, name: (r.name || 'Underpass') + ' (tunnel in the map)', category: 'details', at: { x: +m[0].toFixed(1), z: +m[1].toFixed(1) }, latlon: ll(m[0], m[1]), what: 'Mapped as a tunnel: drawn as a road lowered under what passes over it; no tunnel tube or portal yet.', status: 'open', found: today, by: 'bake' }); }
const low = crossReport.filter(c => c.short > 0.6);
for (const c of low.slice(0, 40)) findings.push({ id: `bake-clear-${Math.round(c.x)}-${Math.round(c.z)}`, name: `${c.up || 'A bridge'} over ${c.dn || 'a road'}`, category: 'details', at: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) }, latlon: ll(c.x, c.z), what: `The deck could not be lifted to full clearance here (${c.short.toFixed(1)} m short): the two roads are too close to their own junctions to climb at their grade.`, status: 'open', found: today, by: 'bake' });
report.counts.findings = { interchanges: clusters.length, lanesGuessed: lanesGuessed.size, roundabouts: ringRoads.length, tunnels: tunnels.length, lowClearance: low.length };
const rmFile = join(OUT, 'roadmap.json');
if (existsSync(rmFile)) {
  const rm = JSON.parse(readFileSync(rmFile, 'utf8'));
  const prev = new Map(rm.places.filter(p => p.by === 'bake').map(p => [p.id, p]));
  // a bake entry someone marked fixed / won't fix keeps that status; an entry the data no longer produces is dropped
  const fresh = findings.map(f => { const p = prev.get(f.id); return p && p.status !== 'open' ? { ...f, status: p.status, note: p.note, found: p.found } : p ? { ...f, found: p.found } : f; });
  rm.places = rm.places.filter(p => p.by !== 'bake').concat(fresh);
  rm.baked = today;
  writeFileSync(rmFile, JSON.stringify(rm, null, 2) + '\n');
}

let total = 0; const sizes = {};
for (const f of ['world.json', 'map.json', 'height16.bin', 'land16.bin']) { sizes[f] = statSync(join(OUT, f)).size; total += sizes[f]; }
sizes.chunks = bytes; total += bytes;
report.sizes = { ...sizes, totalMB: +(total / 1048576).toFixed(2) };
report.counts.chunks = chunks.size;
report.counts.roads = allRoads.length; report.counts.rail = rails.length; report.counts.buildings = bldList.length;
report.counts.names = names.length; report.counts.kinds = Object.fromEntries(kinds.map(k => [k, allRoads.filter(r => r.kind === k).length]));
writeFileSync(join(OUT, 'bake-report.json'), JSON.stringify(report, null, 1));
log('wrote', chunks.size, 'chunks;', JSON.stringify(report.sizes));
log(JSON.stringify(report.counts.kinds));
