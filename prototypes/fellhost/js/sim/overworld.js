// Fellhost — the overworld simulation. Pure: no three.js, no DOM, no clocks, no Math.random. Same seed → same map,
// same parties, same encounters (tests/overworld.test.mjs). The renderer (js/render/overworld-view.js) only draws it.
//
//   const map = worldMap(seed, W)            the fixed land: towns, lake, forests, hills, marsh, roads, lairs (never saved:
//                                            rebuilt from the seed)
//   heightAt(map, x, z) / terrainAt(map, x, z)   land height (map units) and kind: meadow forest hills lake marsh burnt road river
//   map.roads [{ id, tier, w, a, b, ja, jb, pts }] · map.rivers [{ id, name, pts, w[], surf[], depth[] }] · map.crossings
//     [{ x, z, kind: 'bridge' | 'ford', style, a, b, w, surf }] — planned by Net Kit (see 'rivers and roads' below)
//   onRoad / onRiver(map, x, z, pad) · SPEED_K (terrain speed factors; the server's world room uses the same)
//   const st = newWorld(seed, W, opts)        the moving part (saved): clock, player token, roaming parties, rng state
//   const ev = advance(st, map, W, hours, { strength, T, size })   move time on; → events
//        { k: 'meet', party }  a band reached you (or you reached it)    { k: 'arrive', town }   you rode into a town
//        { k: 'day', day }     a new day began (wages, healing)          { k: 'spawn', party }
//   setTarget(st, x, z) / setTargetTown(st, townId)  where the token rides (tap / click on the map)
//   steer(st, dx, dz)                         stick / WASD riding: a direction in map axes (north = -z)
//   bandStrength(party, troops) / troopPower(def)   strength numbers used for chase / flee and the encounter screen
//
// Map units: 1 unit ≈ 25 m of land. Speeds are units per game hour. North = -z (screen up, game-standards §1).
import { terrainFrom } from '../../../../netkit/js/terrain.js';
import { boxRivers, carveRivers } from '../../../../netkit/js/rivers.js';
import { planRoads } from '../../../../netkit/js/roads.js';
import { resolveCrossings } from '../../../../netkit/js/crossings.js';
export const STEP_H = 0.1;                     // the sim moves in tenths of an hour

// ------------------------------------------------------------------ seeded numbers (state is a plain number → saved)
export function rngNext(st) {
  let s = (st.rng = (st.rng + 0x6d2b79f5) >>> 0);
  let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function mulberry(seed) { const st = { rng: (seed >>> 0) || 1 }; return () => rngNext(st); }
const hash2 = (x, z, s) => { let h = Math.imul((x | 0) ^ Math.imul(z | 0, 0x27d4eb2d) ^ s, 0x165667b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// ------------------------------------------------------------------ the fixed land
/** The land from a seed. Pure and quick (~1 ms). `W` = data/world.json. */
export function worldMap(seed, W) {
  const r = mulberry(seed * 7919 + 13);
  const S = W.size, H = S / 2, M = 46;                       // M = margin from the edge
  const rand = (a, b) => a + (b - a) * r();
  const free = (x, z, list, d) => list.every(p => dist(x, z, p.x, p.z) >= d + (p.r || 0));
  // the burnt north (dragon country, M2): the top fifth of the map
  const burntZ = -H + S * 0.2;
  const lake = (() => { for (let k = 0; k < 60; k++) { const x = rand(-H + 120, H - 120), z = rand(burntZ + 80, H - 110); return { x, z, r: rand(42, 60) }; } })();
  const hills = [], forests = [], marshes = [];
  for (let k = 0; k < 40 && hills.length < 6; k++) { const x = rand(-H + M, H - M), z = rand(-H + M, H - M), h = { x, z, r: rand(40, 70), h: rand(5, 11) }; if (free(x, z, [lake], 40)) hills.push(h); }
  for (let k = 0; k < 80 && forests.length < 11; k++) { const x = rand(-H + M, H - M), z = rand(burntZ + 20, H - M), f = { x, z, r: rand(26, 52) }; if (free(x, z, [lake], 20) && free(x, z, forests, 10)) forests.push(f); }
  for (let k = 0; k < 40 && marshes.length < 2; k++) { const x = lake.x + rand(-1, 1) * 120, z = lake.z + rand(-1, 1) * 120, m = { x, z, r: rand(30, 44) }; if (Math.abs(x) < H - M && Math.abs(z) < H - M && dist(x, z, lake.x, lake.z) > lake.r + m.r * 0.4 && free(x, z, forests, 0)) marshes.push(m); }
  const map = { seed, size: S, burntZ, lake, hills, forests, marshes, towns: [], roads: [], lairs: [] };
  // towns: spread out, out of the lake / forests / burnt land
  const avoid = [{ ...lake, r: lake.r + 14 }];
  for (const t of W.towns) {
    let best = null;
    for (let k = 0; k < 400 && !best; k++) {
      const x = rand(-H + M + 10, H - M - 10), z = rand(burntZ + 40, H - M - 10);
      if (!free(x, z, avoid, 0)) continue;
      if (!free(x, z, map.towns, 120 - k * 0.15)) continue;
      if (forests.some(f => dist(x, z, f.x, f.z) < f.r + 6)) continue;
      best = { x, z };
    }
    best ||= { x: rand(-H + M, H - M), z: rand(burntZ + 40, H - M) };
    map.towns.push({ ...t, x: Math.round(best.x * 10) / 10, z: Math.round(best.z * 10) / 10, r: t.kind === 'town' ? 9 : 6 });
  }
  // lairs: where each band kind comes from
  const zoneSpot = zone => {
    for (let k = 0; k < 300; k++) {
      let x, z;
      if (zone === 'forest' && forests.length) { const f = forests[Math.floor(r() * forests.length)]; x = f.x + rand(-0.5, 0.5) * f.r; z = f.z + rand(-0.5, 0.5) * f.r; }
      else if (zone === 'hills' && hills.length) { const h = hills[Math.floor(r() * hills.length)]; x = h.x + rand(-0.4, 0.4) * h.r; z = h.z + rand(-0.4, 0.4) * h.r; }
      else if (zone === 'marsh' && marshes.length) { const m = marshes[Math.floor(r() * marshes.length)]; x = m.x + rand(-0.4, 0.4) * m.r; z = m.z + rand(-0.4, 0.4) * m.r; }
      else if (zone === 'north') { x = rand(-H + M, H - M); z = rand(-H + M, burntZ + 30); }
      else { x = rand(-H + M, H - M); z = rand(-H + M, H - M); }
      if (Math.abs(x) > H - M || Math.abs(z) > H - M) continue;
      if (dist(x, z, lake.x, lake.z) < lake.r + 8) continue;
      if (map.towns.some(t => dist(x, z, t.x, t.z) < 90)) continue;
      return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
    }
    return { x: rand(-H + M, H - M), z: rand(-H + M, -H + 120) };
  };
  for (const [kind, b] of Object.entries(W.bands)) for (let k = 0; k < b.lairs; k++) map.lairs.push({ id: `${kind}-${k}`, kind, ...zoneSpot(b.zone) });
  // the dragon's lair: deep in the burnt north, from its own numbers (adding it moved nothing else on the map)
  if (W.dragon) { const r2 = mulberry(seed * 104729 + 7); map.dragonLair = { x: Math.round((r2() - 0.5) * (S - 2 * M - 60) * 10) / 10, z: Math.round((-H + M + 20 + r2() * Math.max(10, burntZ + H - M - 60)) * 10) / 10, name: W.dragon.name, place: W.dragon.place }; }
  // rivers (down to the lake) and roads (between the towns, routed over the land: Net Kit) — from their own numbers, so
  // nothing else on the map moved when they came in (F1.1)
  Object.assign(map, ways(map, W, seed));
  return map;
}

/** Land height in map units (hills + a gentle roll; the lake bed dips; river beds cut into it). */
export function heightAt(map, x, z) {
  let h = groundBase(map, x, z);
  if (map.rivers) for (const r of map.rivers) {
    const b = r.box, reach = 2 + RIVER_BANK * 2.5;
    if (x < b[0] - reach || x > b[2] + reach || z < b[1] - reach || z > b[3] + reach) continue;
    const n = nearOn(r.pts, x, z), w = lerpAt(r.w, n), half = w / 2, bank = 1.6 + RIVER_BANK * w;
    if (n.d > half + bank) continue;
    const surf = lerpAt(r.surf, n), dep = lerpAt(r.depth, n);
    if (n.d <= half) { const q = n.d / half; h = Math.min(h, surf - dep * (1 - 0.72 * q * q)); }
    else { const q = (n.d - half) / bank, sm = q * q * (3 - 2 * q); h = Math.min(h, (surf - dep * 0.28) * (1 - sm) + h * sm); }
  }
  return h;
}
const RIVER_BANK = 0.55;                                     // a river's bank runs 1.6 + this × its width out from the water
function groundBase(map, x, z) {
  let h = (vnoise(x / 70, z / 70, map.seed) - 0.5) * 3 + (vnoise(x / 23, z / 23, map.seed + 9) - 0.5) * 0.8;
  for (const k of map.hills) { const d = dist(x, z, k.x, k.z) / k.r; if (d < 1.6) h += k.h * Math.exp(-d * d * 2.2); }
  const dl = dist(x, z, map.lake.x, map.lake.z) / map.lake.r;
  if (dl < 1.25) h = h * Math.min(1, Math.max(0, (dl - 0.8) / 0.45)) - 2.2 * Math.max(0, 1 - dl);
  return h;
}

/** What the land is at a point (drives speed, the battlefield and the renderer's dressing). On a bridge or ford = road. */
export function terrainAt(map, x, z) {
  if (dist(x, z, map.lake.x, map.lake.z) < map.lake.r) return 'lake';
  if (onRoad(map, x, z)) return 'road';
  if (onRiver(map, x, z)) return 'river';
  if (map.marshes.some(m => dist(x, z, m.x, m.z) < m.r)) return 'marsh';
  if (map.forests.some(f => dist(x, z, f.x, f.z) < f.r)) return 'forest';
  if (z < map.burntZ) return 'burnt';
  if (map.hills.some(h => dist(x, z, h.x, h.z) < h.r * 0.55)) return 'hills';
  return 'meadow';
}
/** On a road (its drawn half-width + `pad`; the default pad is the sim's: a little either side of the paint). */
export function onRoad(map, x, z, pad = ROAD_PAD) {
  for (const rd of map.roads) {
    const b = rd.box, w = rd.w / 2 + pad;
    if (x < b[0] - w || x > b[2] + w || z < b[1] - w || z > b[3] + w) continue;
    for (let k = 0; k + 1 < rd.pts.length; k++) if (segDist(x, z, rd.pts[k][0], rd.pts[k][1], rd.pts[k + 1][0], rd.pts[k + 1][1]) < w) return true;
  }
  return false;
}
const ROAD_PAD = 1;
/** In a river (its water's half-width + `pad`). */
export function onRiver(map, x, z, pad = 0) {
  for (const r of map.rivers || []) {
    const b = r.box, m = 4 + pad;
    if (x < b[0] - m || x > b[2] + m || z < b[1] - m || z > b[3] + m) continue;
    const n = nearOn(r.pts, x, z);
    if (n.d < lerpAt(r.w, n) / 2 + pad) return true;
  }
  return false;
}
/** Units-per-hour factor by terrain (the server's world room reads the same table). Roads ≈ 1.35× open meadow. */
export const SPEED_K = { road: 1.35, meadow: 1, hills: 0.75, forest: 0.7, marsh: 0.6, burnt: 0.9, river: 0.5, lake: 0 };
const nearOn = (pts, x, z) => {
  let best = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (!best || d < best.d) best = { d, i, t };
  }
  return best;
};
const lerpAt = (A, n) => A[n.i] + (A[n.i + 1] - A[n.i]) * n.t;

// ------------------------------------------------------------------ rivers and roads (Net Kit, F1.1)
// Rivers: one or two run from the edge of the map down to the lake (or into another river), feeling their way down the
// land with a gentle meander, never through a town. Roads: the towns are joined by a spanning tree + one loop (town ↔
// town = road, anything with a village = track); Net Kit routes each over the land (netkit/js/roads.js: slopes climbed
// by slants, rivers crossed where narrow and square, old roads shared, junctions ON the old road), the lake is walled
// off, and every place a road meets a river becomes a crossing chosen by Net Kit (netkit/js/crossings.js: a bridge of
// the nearest town's building culture, or a ford where a track meets shallow water). Kept small: points every few
// units (map.roads[].pts), crossings as { x, z, kind: 'bridge' | 'ford', style, a, b, w, surf }.
export const WAYS = {
  cell: 4, coarse: 8,                 // Net Kit grids (map units): the ground it reads, and the routing grid
  lakePad: 9,                         // roads keep this far off the lake's edge
  simplify: 0.3,                      // a road's line is kept within this of Net Kit's line
  width: { road: 4.6, track: 3.4 },   // drawn widths (map units); the sim's road = this + ROAD_PAD each side
  river: { count: 2, step: 5, width: [3.6, 6.6], depth: [0.45, 1.05], drop: 0.55, names: ['the Wend', 'the Fellwater', 'the Cold Run'] },
};
const NET_CACHE = new Map();
function ways(map, W, seed) {
  // the same land always gives the same ways: planned once per land and copied (the page, the server and tests all ask)
  const key = JSON.stringify([seed, map.size, map.lake, map.hills, map.towns.map(t => [t.id, t.kind, t.x, t.z]), map.dragonLair ?? null, W.rivers ?? null]);
  let txt = NET_CACHE.get(key);
  if (!txt) { txt = JSON.stringify(planWays(map, W, seed)); NET_CACHE.set(key, txt); if (NET_CACHE.size > 6) NET_CACHE.delete(NET_CACHE.keys().next().value); }
  return JSON.parse(txt);
}
/** The building culture of a town (House Kit) — the renderer builds it so and Net Kit picks its bridges by it. */
export const townCulture = t => (t.kind === 'town' ? (t.faction === 'brightwater' || t.faction === 'calder' ? 'stone-town' : 'market-town') : 'timber-village');
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const boxOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];

function planWays(map, W, seed) {
  const H = map.size / 2, L = map.lake, cfg = { ...WAYS.river, ...(W.rivers || {}) };
  // ---- rivers
  const R = mulberry(seed * 31337 + 101), rivers = [], starts = [];
  const angD = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
  for (let k = 0; k < cfg.count; k++) {
    for (let tries = 0; tries < 40; tries++) {
      const a = R() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      const tx = dx > 0 ? (H - 8 - L.x) / dx : dx < 0 ? (-H + 8 - L.x) / dx : Infinity, tz = dz > 0 ? (H - 8 - L.z) / dz : dz < 0 ? (-H + 8 - L.z) / dz : Infinity, te = Math.min(tx, tz);
      const sx = L.x + dx * te, sz = L.z + dz * te, phase = R() * Math.PI * 2;
      if (te < L.r + 140 || starts.some(b => angD(a, b) < 1.3)) continue;
      if (map.towns.some(t => dist(sx, sz, t.x, t.z) < t.r + 30) || (map.dragonLair && dist(sx, sz, map.dragonLair.x, map.dragonLair.z) < 50)) continue;
      const line = traceRiver(map, sx, sz, phase, cfg, rivers);
      if (!line) continue;
      starts.push(a);
      const n = line.pts.length, surface = [], width = [], depth = [];
      let s = Infinity;
      line.pts.forEach((p, i) => { s = Math.min(s, groundBase(map, p[0], p[1]) - cfg.drop); surface.push(r2(s)); const f = i / Math.max(1, n - 1); width.push(r2(cfg.width[0] + (cfg.width[1] - cfg.width[0]) * f)); depth.push(r2(cfg.depth[0] + (cfg.depth[1] - cfg.depth[0]) * f)); });
      if (line.joins) { const o = rivers.find(r => r.id === line.joins); const m = nearOn(o.pts, ...line.pts[n - 1]); surface[n - 1] = Math.max(Math.min(surface[n - 2] ?? surface[n - 1], lerpAt(o.surface, m)), surface[n - 1]); }
      rivers.push({ id: 'river' + (k + 1), name: cfg.names[k] || 'a river', kind: 'river', pts: line.pts, surface, width, depth, mouth: line.joins ? 'river' : 'lake', joins: line.joins, flow: 0 });
      break;
    }
  }
  for (const r of rivers) { const s = [0]; for (let i = 1; i < r.pts.length; i++) s.push(s[i - 1] + dist(r.pts[i][0], r.pts[i][1], r.pts[i - 1][0], r.pts[i - 1][1])); r.s = s.map(r2); r.length = r2(s[s.length - 1]); }
  boxRivers(rivers);
  // ---- roads (Net Kit, pinned: our towns, our rivers, our links; the lake walled off)
  const T = terrainFrom({ groundAt: (x, z) => groundBase(map, x, z), bounds: [-H, -H, H, H], cell: WAYS.cell, coarse: WAYS.coarse, seed });
  carveRivers(T, rivers);
  const places = map.towns.map(t => ({ id: t.id, kind: t.kind === 'town' ? 'town' : 'village', name: t.name, at: [t.x, t.z], y: groundBase(map, t.x, t.z), radius: t.r, culture: townCulture(t) }));
  // the tree's links to a town are roads; village to village and the loop are tracks (narrower; they may ford)
  const links = townLinks(map.towns).map(([i, j], k, all) => { const a = map.towns[i], b = map.towns[j], loop = k === all.length - 1 && all.length >= map.towns.length; return { from: a.id, to: b.id, tier: !loop && (a.kind === 'town' || b.kind === 'town') ? 'road' : 'track' }; });
  const roads = planRoads(T, rivers, places, [], { links, blocked: (x, z) => dist(x, z, L.x, L.z) < L.r + WAYS.lakePad });
  // a stub Net Kit leaves where a later road starts out along an earlier one (a few units from a town onto a road that
  // already ends there) runs under that road's paint: dropped (only if no other road ends on it)
  const covered = rd => { const o = roads.filter(q => q !== rd); for (let i = 0; i + 1 < rd.pts.length; i++) { const a = rd.pts[i], b = rd.pts[i + 1], n = Math.ceil(dist(a[0], a[1], b[0], b[1])); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; if (map.towns.some(t => dist(x, z, t.x, t.z) < t.r)) continue; if (!o.some(q => q.pts.some((p, j) => j + 1 < q.pts.length && segDist(x, z, p[0], p[1], q.pts[j + 1][0], q.pts[j + 1][1]) < 1.5))) return false; } } return true; };
  for (let i = roads.length - 1; i >= 0; i--) { const rd = roads[i]; if (!roads.some(q => q.ends.some(e => e.road === rd.id)) && covered(rd)) roads.splice(i, 1); }
  const crossings = resolveCrossings(T, roads, rivers, places, { seed });
  // ---- kept small
  const id = new Map(roads.map((r, i) => [r.id, 'road' + (i + 1)]));
  const outRoads = roads.map(r => {
    const decks = crossings.filter(c => c.road === r.id).flatMap(c => [c.spec.a, c.spec.b]);
    const pts = simplifyKeep(r.pts, WAYS.simplify, p => decks.some(q => Math.abs(q[0] - p[0]) < 0.02 && Math.abs(q[1] - p[1]) < 0.02)).map(p => [r1(p[0]), r1(p[1])]);
    return { id: id.get(r.id), tier: r.tier, w: WAYS.width[r.tier] ?? WAYS.width.road, a: r.ends[0].place ?? null, b: r.ends[1].place ?? null, ja: r.ends[0].road ? id.get(r.ends[0].road) : null, jb: r.ends[1].road ? id.get(r.ends[1].road) : null, pts, box: boxOf(pts) };
  });
  const outCross = crossings.map(c => { const rd = outRoads.find(o => o.id === id.get(c.road)); return { id: c.id, road: rd.id, river: c.river, kind: c.wet ? 'ford' : 'bridge', style: c.kind, x: r1(c.at[0]), z: r1(c.at[1]), a: [r1(c.spec.a[0]), r1(c.spec.a[1])], b: [r1(c.spec.b[0]), r1(c.spec.b[1])], w: r1(rd.w + (c.wet ? 0 : 0.8)), surf: r2(c.surface) }; });
  const outRivers = rivers.map(r => ({ id: r.id, name: r.name, mouth: r.mouth, joins: r.joins, pts: r.pts.map(p => [r1(p[0]), r1(p[1])]), w: r.width, surf: r.surface, depth: r.depth, box: boxOf(r.pts) }));
  return { rivers: outRivers, roads: outRoads, crossings: outCross, roadsFailed: roads.failed?.length || 0 };
}

/** Which towns a road joins: a spanning tree (Prim, nearest first) + one loop between the two closest not yet joined. */
function townLinks(towns) {
  const inTree = new Set([0]), edges = [];
  while (inTree.size < towns.length) {
    let bd = Infinity, bi = -1, bj = -1;
    for (const i of inTree) for (let j = 0; j < towns.length; j++) if (!inTree.has(j)) { const d = dist(towns[i].x, towns[i].z, towns[j].x, towns[j].z); if (d < bd) { bd = d; bi = i; bj = j; } }
    inTree.add(bj); edges.push([bi, bj]);
  }
  let extra = null, ed = Infinity;
  for (let i = 0; i < towns.length; i++) for (let j = i + 1; j < towns.length; j++) {
    if (edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue;
    const d = dist(towns[i].x, towns[i].z, towns[j].x, towns[j].z); if (d < ed) { ed = d; extra = [i, j]; }
  }
  if (extra) edges.push(extra);
  return edges;
}

/** A river's line from (x, z) toward the lake: each step takes the lowest of five headings round the wanted one. */
function traceRiver(map, x, z, phase, cfg, others) {
  const L = map.lake, pts = [[x, z]], step = cfg.step;
  let s = 0;
  for (let n = 0; n < 260; n++) {
    const dl = dist(x, z, L.x, L.z), toLake = Math.atan2(L.z - z, L.x - x);
    if (dl < L.r - 3) return { pts, joins: null };
    const want = toLake + 0.62 * Math.sin(s / 42 + phase) * Math.min(1, (dl - L.r) / 70);
    let best = null;
    for (const off of [-0.55, -0.27, 0, 0.27, 0.55]) {
      const h = want + off, nx = x + Math.cos(h) * step, nz = z + Math.sin(h) * step;
      let c = groundBase(map, nx, nz) + 1.4 * Math.abs(off);
      for (const t of map.towns) { const d = dist(nx, nz, t.x, t.z); if (d < t.r + 22) c += 60 + (t.r + 22 - d) * 4; }
      if (!best || c < best.c) best = { c, nx, nz };
    }
    x = best.nx; z = best.nz; s += step;
    if (Math.abs(x) > map.size / 2 - 4 || Math.abs(z) > map.size / 2 - 4) return null;
    if (map.towns.some(t => dist(x, z, t.x, t.z) < t.r + 8)) return null;
    // meets an earlier river: it ends on it (a tributary)
    for (const o of others) { const m = nearOn(o.pts, x, z); if (m.d < 9) { const a = o.pts[m.i], b = o.pts[m.i + 1]; pts.push([a[0] + (b[0] - a[0]) * m.t, a[1] + (b[1] - a[1]) * m.t]); return pts.length > 6 ? { pts, joins: o.id } : null; } }
    pts.push([x, z]);
  }
  return null;
}

/** Douglas-Peucker that never drops a point `keep(p)` says to keep (a deck end). */
function simplifyKeep(pts, tol, keep) {
  if (pts.length < 3) return pts.slice();
  const k = new Uint8Array(pts.length); k[0] = k[pts.length - 1] = 1;
  pts.forEach((p, i) => { if (keep(p)) k[i] = 1; });
  const fixed = [...k.keys()].filter(i => k[i]), stack = [];
  for (let q = 0; q + 1 < fixed.length; q++) stack.push([fixed[q], fixed[q + 1]]);
  while (stack.length) {
    const [a, b] = stack.pop(); let bd = -1, bi = -1;
    for (let i = a + 1; i < b; i++) { const d = segDist(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]); if (d > bd) { bd = d; bi = i; } }
    if (bd > tol) { k[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((p, i) => k[i]);
}

// ------------------------------------------------------------------ strength
/** One soldier's worth in a fight (a militia man ≈ 1). Riders and bows count a little more. */
export function troopPower(def) {
  if (!def) return 0;
  const p = (def.hp / 34) * (def.atk / 6) / ((def.every || 1.25) / 1.25) * (1 + (def.def || 0) * 0.06);
  return Math.sqrt(p) * (def.mount ? 1.35 : 1) * (def.range ? 1.1 : 1);
}
export function bandStrength(party, troops) {
  let s = 0; for (const [id, n] of Object.entries(party.troops)) s += troopPower(troops[id]) * n; return s;
}
export const bandCount = party => Object.values(party.troops).reduce((a, b) => a + b, 0);

// ------------------------------------------------------------------ the moving part
export function newWorld(seed, W, { start = null } = {}) {
  const map = worldMap(seed, W);
  const home = map.towns.find(t => t.id === start) || map.towns[0];
  const st = { seed, rng: (seed * 2654435761) >>> 0 || 1, day: 1, hour: 8, player: { x: home.x, z: home.z + home.r + 4, tx: null, tz: null, town: null, sx: 0, sz: 0 }, parties: [], nextId: 1, lastTown: home.id, recruitsDay: 0 };
  // a first few bands, already roaming, none near the start
  for (const l of map.lairs) { const b = W.bands[l.kind]; if ((b.fromDay || 1) <= 1) spawnAt(st, map, W, l); }
  return st;
}

function spawnAt(st, map, W, lair) {
  const b = W.bands[lair.kind];
  const scale = Math.min(b.maxScale || 3, 1 + (st.day - 1) * (b.growth || 0.05));
  const n = Math.max(4, Math.round((b.size[0] + (b.size[1] - b.size[0]) * rngNext(st)) * scale));
  const troops = {};
  let left = n;
  b.troops.forEach(([id, share], k) => { const c = k === b.troops.length - 1 ? left : Math.min(left, Math.round(n * share)); if (c > 0) troops[id] = c; left -= c; });
  const a = rngNext(st) * Math.PI * 2, d = 4 + rngNext(st) * 10;
  const p = { id: st.nextId++, kind: lair.kind, lair: lair.id, x: lair.x + Math.cos(a) * d, z: lair.z + Math.sin(a) * d, gx: lair.x, gz: lair.z, mode: 'wander', troops, born: st.day, wait: 0 };
  st.parties.push(p);
  return p;
}

export function setTarget(st, x, z) { st.player.tx = x; st.player.tz = z; st.player.town = null; st.player.sx = st.player.sz = 0; }
export function setTargetTown(st, map, townId) { const t = map.towns.find(q => q.id === townId); if (!t) return; st.player.tx = t.x; st.player.tz = t.z; st.player.town = t.id; st.player.sx = st.player.sz = 0; }
/** Stick / keys: ride in a direction (map axes, north = -z). (0, 0) stops. */
export function steer(st, dx, dz) { const l = Math.hypot(dx, dz); st.player.sx = l > 0.05 ? dx / Math.max(1, l) : 0; st.player.sz = l > 0.05 ? dz / Math.max(1, l) : 0; if (l > 0.05) { st.player.tx = st.player.tz = null; st.player.town = null; } }
export const moving = st => !!(st.player.sx || st.player.sz || st.player.tx != null);

/** Units per hour for the player's company: slower when big (owner: "time passes while you move"). */
export function playerSpeed(T, size) { return Math.max(T.mapSpeedMin, T.mapSpeed - size * T.mapSpeedPerMan); }

/**
 * Move time on by `hours` (in STEP_H pieces). Parties wander, chase or run by strength; the token rides toward its
 * target. Stops early at the first 'meet' or 'arrive' (the game opens a screen). `strength` = the player company's.
 */
export function advance(st, map, W, hours, { strength = 30, T, size = 30, troops, ignore = null } = {}) {
  const ev = [];
  const H = map.size / 2;
  let left = hours;
  while (left > 1e-6) {
    const dt = Math.min(STEP_H, left); left -= dt;
    st.hour += dt;
    if (st.hour >= 24) {
      st.hour -= 24; st.day++; ev.push({ k: 'day', day: st.day });
      // a dragon sighting: from some day on, now and then he finds a company in the northern half
      if (W.dragon && st.day >= W.dragon.sightFrom && dragonAwake(st, W) && st.player.z < 0 && rngNext(st) < W.dragon.sightChance && !map.towns.some(t => dist(st.player.x, st.player.z, t.x, t.z) < t.r + 2)) { ev.push({ k: 'dragon', why: 'sighting' }); return ev; }
    }
    // the token
    const P = st.player;
    let dx = 0, dz = 0;
    if (P.sx || P.sz) { dx = P.sx; dz = P.sz; }
    else if (P.tx != null) { dx = P.tx - P.x; dz = P.tz - P.z; }
    const dl = Math.hypot(dx, dz);
    if (dl > 0.01) {
      const ter = terrainAt(map, P.x, P.z);
      const sp = playerSpeed(T, size) * (SPEED_K[ter] ?? 1) * dt;
      const k = P.sx || P.sz ? sp / dl : Math.min(1, sp / dl);
      let nx = P.x + dx * k, nz = P.z + dz * k;
      if (terrainAt(map, nx, nz) === 'lake') { nx = P.x; nz = P.z; P.tx = P.tz = null; P.sx = P.sz = 0; }
      P.x = Math.max(-H + 6, Math.min(H - 6, nx)); P.z = Math.max(-H + 6, Math.min(H - 6, nz));
      if (P.tx != null && dist(P.x, P.z, P.tx, P.tz) < 0.6) { P.tx = P.tz = null; }
    }
    // the dragon: ride near his lair and he wakes (not while he is beaten and sleeping)
    if (map.dragonLair && W.dragon && dragonAwake(st, W) && dist(P.x, P.z, map.dragonLair.x, map.dragonLair.z) < W.dragon.range) { P.tx = P.tz = null; P.sx = P.sz = 0; P.town = null; ev.push({ k: 'dragon', why: 'lair' }); return ev; }
    // reached a town?
    if (P.town) {
      const t = map.towns.find(q => q.id === P.town);
      if (t && dist(P.x, P.z, t.x, t.z) < t.r) { P.town = null; P.tx = P.tz = null; st.lastTown = t.id; ev.push({ k: 'arrive', town: t.id }); return ev; }
    }
    // the bands
    for (const p of st.parties) {
      const b = W.bands[p.kind];
      if (p.wait > 0) { p.wait -= dt; continue; }
      const d = dist(p.x, p.z, P.x, P.z);
      const inTown = map.towns.some(t => dist(P.x, P.z, t.x, t.z) < t.r + 2);
      const ratio = bandStrength(p, troops) / Math.max(1, strength);
      if (d < b.sight && !inTown && ratio > T.chaseRatio) p.mode = 'chase';
      else if (d < b.sight * 0.8 && ratio < T.fleeRatio) p.mode = 'flee';
      else if (p.mode !== 'wander') { p.mode = 'wander'; p.gx = p.x; p.gz = p.z; }
      let tx = p.gx, tz = p.gz;
      if (p.mode === 'chase') { tx = P.x; tz = P.z; }
      else if (p.mode === 'flee') { tx = p.x + (p.x - P.x); tz = p.z + (p.z - P.z); }
      else if (dist(p.x, p.z, p.gx, p.gz) < 2) {
        const lair = map.lairs.find(l => l.id === p.lair) || { x: 0, z: 0 };
        const a = rngNext(st) * Math.PI * 2, rr = 20 + rngNext(st) * T.wanderRange;
        p.gx = lair.x + Math.cos(a) * rr; p.gz = lair.z + Math.sin(a) * rr;
        if (terrainAt(map, p.gx, p.gz) === 'lake' || map.towns.some(t => dist(p.gx, p.gz, t.x, t.z) < 30)) { p.gx = lair.x; p.gz = lair.z; }
        p.wait = rngNext(st) * 2;
        tx = p.gx; tz = p.gz;
      }
      const ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz);
      if (dd > 0.01) {
        const sp = b.speed * (SPEED_K[terrainAt(map, p.x, p.z)] || 0.5) * (p.mode === 'chase' ? 1 : p.mode === 'flee' ? 0.95 : 0.6) * dt;
        let nx = p.x + ddx / dd * Math.min(dd, sp), nz = p.z + ddz / dd * Math.min(dd, sp);
        if (terrainAt(map, nx, nz) === 'lake') { nx = p.x; nz = p.z; p.gx = p.x; p.gz = p.z; p.mode = 'wander'; }
        p.x = Math.max(-H + 8, Math.min(H - 8, nx)); p.z = Math.max(-H + 8, Math.min(H - 8, nz));
      }
      if (ignore !== p.id && dist(p.x, p.z, P.x, P.z) < T.meetRange && !inTown) { ev.push({ k: 'meet', party: p.id, chased: p.mode === 'chase' }); return ev; }
    }
    // spawning: each lair keeps its bands, checked once an hour
    if (Math.floor(st.hour) !== Math.floor(st.hour - dt)) {
      for (const l of map.lairs) {
        const b = W.bands[l.kind];
        if ((b.fromDay || 1) > st.day) continue;
        const have = st.parties.filter(p => p.lair === l.id).length;
        if (have < b.keep && rngNext(st) < T.spawnChance) {
          if (dist(l.x, l.z, P.x, P.z) < 50) continue;            // never pops out next to you
          ev.push({ k: 'spawn', party: spawnAt(st, map, W, l).id });
        }
      }
    }
  }
  return ev;
}

/** Is the dragon about? (Beaten, he sleeps W.dragon.sleepDays days.) */
export function dragonAwake(st, W) { const s = st.dragonSlain; return s == null || st.day - s >= (W.dragon?.sleepDays ?? 12); }
/** The dragon's battle: his health today and his brood (a band). Pure. */
export function dragonBattle(st, W, rnd = () => rngNext(st)) {
  const D = W.dragon, n = Math.round(D.broodSize[0] + (D.broodSize[1] - D.broodSize[0]) * rnd()) + Math.min(80, st.day * 2);
  const troops = {}; let left = n;
  D.brood.forEach(([id, share], k) => { const c = k === D.brood.length - 1 ? left : Math.round(n * share); if (c > 0) troops[id] = c; left -= c; });
  return { name: D.name, hp: D.hp + D.hpPerDay * (st.day - 1), troops };
}
/** After the dragon fight: beaten = he sleeps; the company is pushed back out of his reach either way. */
export function afterDragon(st, map, W, won) {
  if (won) st.dragonSlain = st.day;
  const L = map.dragonLair, P = st.player; if (!L) return;
  const d = dist(P.x, P.z, L.x, L.z) || 1, want = W.dragon.range + 12;
  if (d < want) { P.x = L.x + (P.x - L.x) / d * want; P.z = L.z + (P.z - L.z) / d * want; }
  P.tx = P.tz = null; P.sx = P.sz = 0;
}
export function removeParty(st, id) { const i = st.parties.findIndex(p => p.id === id); if (i >= 0) st.parties.splice(i, 1); }
/** After a battle the band that won stays, smaller; it waits a while before it moves again. */
export function shrinkParty(st, id, troopsLeft) {
  const p = st.parties.find(q => q.id === id); if (!p) return;
  p.troops = Object.fromEntries(Object.entries(troopsLeft).filter(([, n]) => n > 0));
  if (!bandCount(p)) removeParty(st, id); else { p.wait = 3; p.mode = 'wander'; }
}
/** Pull back from a band: the token is pushed away from it and the band waits (it lost sight of you). */
export function pullBack(st, map, id, T) {
  const p = st.parties.find(q => q.id === id); if (!p) return;
  const P = st.player, d = dist(P.x, P.z, p.x, p.z) || 1, H = map.size / 2 - 8;
  P.x = Math.max(-H, Math.min(H, P.x + (P.x - p.x) / d * T.pullBackDistance)); P.z = Math.max(-H, Math.min(H, P.z + (P.z - p.z) / d * T.pullBackDistance));
  if (terrainAt(map, P.x, P.z) === 'lake') { P.x -= (P.x - p.x) / d * T.pullBackDistance; P.z -= (P.z - p.z) / d * T.pullBackDistance; }
  P.tx = P.tz = null; P.sx = P.sz = 0; P.town = null;
  p.wait = T.pullBackHours; p.mode = 'wander'; p.gx = p.x; p.gz = p.z;
  st.hour += 1; if (st.hour >= 24) { st.hour -= 24; st.day++; }
}
/** Send the company back to a town (after a defeat). */
export function placeAtTown(st, map, townId) {
  const t = map.towns.find(q => q.id === townId) || map.towns[0];
  Object.assign(st.player, { x: t.x, z: t.z + t.r + 4, tx: null, tz: null, town: null, sx: 0, sz: 0 });
}
export function nearestTown(map, x, z) { let best = map.towns[0], bd = Infinity; for (const t of map.towns) { const d = dist(x, z, t.x, t.z); if (d < bd) { bd = d; best = t; } } return best; }
export const clockText = st => `Day ${st.day}, ${String(Math.floor(st.hour)).padStart(2, '0')}:${String(Math.floor((st.hour % 1) * 60)).padStart(2, '0')}`;
export const isNight = st => st.hour < 6 || st.hour >= 20;
