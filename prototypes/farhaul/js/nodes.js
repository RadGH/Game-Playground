// Farhaul — where the nodes stand (H12; docs/haulroad.md §7.4). PURE (reads a Realm Kit realm and data/nodes.json), so the
// page, the Node tests and later the co-op server put the same nodes in the same spots for the same seed. The page works
// them out once for a new world (and for a world saved before H12) and hands them to the sim (state.world.nodes).
//
//   reachGrid(realm, from, opts?)   → { cell, n, ok: Uint8Array, at(x, z) → bool, near(x, z, r) → bool }
//                                     where a jeep can get to from `from` [x, z]: a flood over the world grid's height
//                                     (realm.planH) on `place.reach.cell` m cells, no step steeper than `climb` (rise / run),
//                                     never through water — except along a road (its bridges and fords)
//   placeNodes(realm, data, { landing })  → [{ id, kind, purity, ring, at: [x, y, z], yaw, r, land, province }]
//                                     the design's counts per ring (data.nodes.counts), each node on dry gentle open ground
//                                     at least `place.gap` m (edge to edge) from roads, towns and every other node, Lumite
//                                     only in the Crystal Fields, and within reach of a jeep from the Landing (way: 'jeep'; a
//                                     seed whose Crystal Fields are all tall rock: 'climb' — steeper — then 'foot')
//   nodeRadius(data, kind, purity)  → its drawn footprint's radius (m)
//   landAt(realm, x, z)             → { id, name, province, label } the land (Realm Kit feature) under a point
import { createRng, hashSeed } from './sim/rng.js';

const r2 = v => Math.round(v * 100) / 100;
export const nodeRadius = (data, kind, purity) => data.nodes.kinds[kind].pieces[purity].width / 2;

/** Which land (a Realm Kit 'land' feature: a connected region of one province) holds a point. */
export function landAt(realm, x, z) {
  const lk = realm.shape.lookup(); realm.shape.regionAt(x, z, lk);
  const seed = realm.L.seeds[lk.id[0]];
  const f = (realm.features || []).find(g => g.kind === 'land' && g.regions?.includes(seed.id));
  const p = realm.provinceAt(x, z);
  return { id: f?.id ?? `region${seed.id}`, name: f?.name || null, province: p.id, label: p.label };
}

export function reachGrid(realm, from, { cell = 16, climb = 0.42 } = {}) {
  const S = realm.size, n = Math.ceil(S / cell) + 1;
  const H = new Float32Array(n * n), pass = new Uint8Array(n * n), road = new Uint8Array(n * n);
  const net = { road: 1e9, roadTier: '', trail: 1e9, town: 0 }, so = realm.newSurfaceOut();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = Math.min(S - 1, i * cell), z = Math.min(S - 1, j * cell), k = j * n + i;
    const h = realm.planH(x, z); H[k] = h;
    realm.netAt(x, z, net);
    const onRoad = net.road < cell * 0.6 || net.town > 0;
    road[k] = onRoad ? 1 : 0;
    if (onRoad) { pass[k] = 1; continue; }
    realm.surfaceAt(x, z, h, 0, so);
    pass[k] = so.water > h - 0.05 ? 0 : 1;
  }
  const ok = new Uint8Array(n * n), q = new Int32Array(n * n);
  const idx = (x, z) => Math.max(0, Math.min(n - 1, Math.round(z / cell))) * n + Math.max(0, Math.min(n - 1, Math.round(x / cell)));
  let h0 = 0, e = 0;
  const s = idx(from[0], from[1]);
  ok[s] = 1; q[e++] = s;
  while (h0 < e) {
    const k = q[h0++], i = k % n, j = (k - i) / n;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const kk = jj * n + ii; if (ok[kk] || !pass[kk]) continue;
      if (!(road[k] && road[kk]) && Math.abs(H[kk] - H[k]) / cell > climb) continue;
      ok[kk] = 1; q[e++] = kk;
    }
  }
  const at = (x, z) => !!ok[idx(x, z)];
  const near = (x, z, r) => { for (let dz = -r; dz <= r; dz += cell) for (let dx = -r; dx <= r; dx += cell) if (at(x + dx, z + dz)) return true; return false; };
  return { cell, n, ok, at, near };
}

/** Dry gentle open ground for a node of radius r at (x, z)? (the exact ground: realm.groundAt / waterAt; a pool wants
 *  flatter ground than an outcrop: its rim covers about ±0.3 m) */
function goodSpot(realm, P, x, z, r, so, steep) {
  if (realm.waterAt(x, z) !== null) return false;
  const h = realm.groundAt(x, z);
  let lo = h, hi = h;
  for (let a = 0; a < 8; a++) {
    const px = x + Math.cos(a / 8 * 6.2832) * (r + 3), pz = z + Math.sin(a / 8 * 6.2832) * (r + 3);
    if (realm.waterAt(px, pz) !== null) return false;
    const g = realm.groundAt(px, pz); lo = Math.min(lo, g); hi = Math.max(hi, g);
  }
  if ((hi - lo) / (2 * (r + 3)) > steep) return false;
  // open ground: no wood over it or round it (a node reads from the road, not from inside a thicket)
  realm.surfaceAt(x, z, h, 0, so);
  if (so.canopy > P.canopy) return false;
  for (let a = 0; a < 8; a++) {
    const px = x + Math.cos(a / 8 * 6.2832 + 0.4) * (r + 8), pz = z + Math.sin(a / 8 * 6.2832 + 0.4) * (r + 8);
    realm.surfaceAt(px, pz, realm.planH(px, pz), 0, so);
    if (so.canopy > P.canopy) return false;
  }
  return true;
}

const RINGS = ['home', 'middle', 'outer'];

export function placeNodes(realm, data, { landing }) {
  const N = data.nodes, P = N.place, S = realm.size;
  const zones = realm.L.zones, c = zones.center;
  const ringOf = id => zones.list.find(z => z.id === id);
  // the jeep's reach first; a province-bound kind (Lumite) that finds no spot a jeep reaches (a seed whose Crystal Fields
  // are all tall rock) takes the nearest kind of way after it: a steeper climb (a motorbike or a scramble), then on foot
  const grids = {};
  const reachOf = way => (grids[way] ||= reachGrid(realm, [landing[0], landing[2]], { ...P.reach, climb: P.ways[way] }));
  // where a province-bound kind may stand: the province's own cells in each ring (sampled every 32 m)
  const cells = {};
  const provinceCells = (prov, ringId) => {
    const key = prov + ringId; if (cells[key]) return cells[key];
    const out = [];
    for (let x = P.edge; x < S - P.edge; x += 32) for (let z = P.edge; z < S - P.edge; z += 32) if (realm.provinceAt(x, z).id === prov && realm.zoneAt(x, z)?.id === ringId) out.push([x, z]);
    return (cells[key] = out);
  };
  const towns = realm.settlements?.() || [];
  const net = { road: 1e9, roadTier: '', trail: 1e9, town: 0 }, so = realm.newSurfaceOut();
  const placed = [];
  const clear = (x, z, r) => {
    if (x < P.edge || z < P.edge || x > S - P.edge || z > S - P.edge) return false;
    if (Math.hypot(x - landing[0], z - landing[2]) < P.landingGap) return false;
    for (const t of towns) if (Math.hypot(x - t.x, z - t.z) < (t.R || 60) + P.townGap + r) return false;
    realm.netAt(x, z, net);
    if (net.town > 0 || net.road < P.gap + r || net.trail < P.trailGap + r) return false;
    for (const o of placed) if (Math.hypot(x - o.at[0], z - o.at[2]) < P.gap + r + o.r) return false;
    return true;
  };
  for (const ringId of RINGS) {
    const ring = ringOf(ringId), want = N.counts[ringId] || {};
    const lo = Math.max(ring.from, 1), hi = ring.to ?? S * 0.75;
    for (const [kind, byPurity] of Object.entries(want)) {
      const K = N.kinds[kind];
      for (const [purity, count] of Object.entries(byPurity)) {
        const r = nodeRadius(data, kind, purity);
        for (let k = 0; k < count; k++) {
          const rng = createRng(hashSeed(realm.seed, 'node', ringId, kind, purity, k));
          let best = null;
          const own = K.province ? provinceCells(K.province, ringId) : null;
          if (own && !own.length) continue;
          for (const way of K.province ? Object.keys(P.ways) : ['jeep']) {
            const reach = reachOf(way);
            // (only the province's cells this way reaches are tried; none = the next way at once)
            const pool = own ? own.filter(([x, z]) => reach.near(x, z, P.reach.near + 16)) : null;
            if (pool && !pool.length) continue;
            // rougher ground is allowed step by step when a ring (or the Crystal Fields' tall rocks) has no gentle spot left
            for (let t = 0, relax = 1; t < P.tries * 3 && !best; t++) {
              if (t && t % P.tries === 0) relax *= 1.35;
              let x, z;
              if (pool) { const [cx, cz] = pool[Math.floor(rng.next() * pool.length)]; x = cx + (rng.next() - 0.5) * 32; z = cz + (rng.next() - 0.5) * 32; }
              else {
                // an even spread over the ring's area, toward the province hint first (the first half of each round)
                const a = rng.next() * Math.PI * 2, d = Math.sqrt(lo * lo + rng.next() * (hi * hi - lo * lo));
                x = c[0] + Math.cos(a) * d; z = c[1] + Math.sin(a) * d;
              }
              if (realm.zoneAt(x, z)?.id !== ringId) continue;
              const prov = realm.provinceAt(x, z);
              if (K.province && prov.id !== K.province) continue;
              if (!K.province && t % P.tries < P.tries / 2 && !(prov.holds || []).includes(K.hint)) continue;
              if (!clear(x, z, r) || !goodSpot(realm, P, x, z, r, so, (K.work === 'fill' ? P.steepFill : P.steep) * relax)) continue;
              if (!reach.near(x, z, P.reach.near)) continue;
              best = { x, z, prov, way };
            }
            if (best) break;
          }
          if (!best) continue;
          const land = landAt(realm, best.x, best.z);
          placed.push({
            id: `n-${ringId[0]}${kind}-${purity[0]}${k}`, kind, purity, ring: ringId,
            at: [r2(best.x), r2(realm.groundAt(best.x, best.z)), r2(best.z)], yaw: r2(rng.next() * Math.PI * 2), r,
            land: land.id, landName: land.name, province: best.prov.id, way: best.way,
          });
        }
      }
    }
  }
  return placed;
}
