// House Kit — where a town leaves room for nature (pure, no three.js). Owner 2026-11-30: "We should incorporate places
// where decoration can be placed, and tie that into our new biome/tree kit system so they can automatically fit the
// biome." townDecor() reads a planned place (describeLayout's result, optionally its walls) and lists SLOTS: what kind of
// spot it is and how much room it has. js/decor-biome.js fills them from the Biome Kit / Tree Kit for the town's biome
// (a desert town gets palms and cacti, a taiga town spruces); a game may fill them with anything else.
//
//   const slots = townDecor(L, S, { seed, walls, bounds })
//   [{ kind, at:[x, z], r, canopy?, cells?, cell?, size? }]
//     'yard tree'    in a back yard's far corner: r = trunk room on the ground, canopy = room before the roof's reach
//     'street tree'  on a verge in a gap between plots (never in a front yard, on a lane or a gate's path)
//     'planter'      just outside a market square's corners
//     'green'        an open patch inside the town (a small park / village green): cells [[x, z]…] of `cell` m
//     'copse'        open ground between the town and the plot's edge: cells as above
//     'wall foot'    along the outside of a town wall, clear of its gates and roads
// Every slot keeps `r` metres clear of every collider, lane, junction and connector (L.boxes + the road network).

import { roadKeepOut } from './roads.js';
import { houseReachBox, boxesOverlap, insideBox } from './layout.js';

const r2 = v => Math.round(v * 100) / 100;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** distance from a point to an oriented layout box (0 inside) */
function boxDist(b, x, z) {
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), ox = x - b.at[0], oz = z - b.at[1];
  const lx = Math.abs(ox * c - oz * s) - b.w / 2, lz = Math.abs(ox * s + oz * c) - b.d / 2;
  return Math.hypot(Math.max(0, lx), Math.max(0, lz));
}

export function townDecor(L, S, { seed = 1, walls = [], bounds = null, cell = 6 } = {}) {
  const r = rng(seed * 2971 + 5), D = S.decor || {}, out = [];
  const roads = L.roads ? roadKeepOut(L.roads, 0.6, S) : [];
  const solids = L.boxes.filter(b => !/opening/.test(b.kind || ''));
  // a quick grid of everything solid (8 m buckets) so a big town stays fast
  const G = 8, grid = new Map();
  const put = b => { const R = Math.hypot(b.w, b.d) / 2; for (let i = Math.floor((b.at[0] - R) / G); i <= Math.floor((b.at[0] + R) / G); i++) for (let k = Math.floor((b.at[1] - R) / G); k <= Math.floor((b.at[1] + R) / G); k++) { const key = i * 65536 + k; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(b); } };
  for (const b of [...solids, ...roads]) put(b);
  const reach = L.houses.map(h => houseReachBox(h.house, S, 'low'));
  for (const b of reach) put({ ...b, reach: true });
  const near = (x, z, R) => { const seen = new Set(), res = []; for (let i = Math.floor((x - R) / G); i <= Math.floor((x + R) / G); i++) for (let k = Math.floor((z - R) / G); k <= Math.floor((z + R) / G); k++) for (const b of grid.get(i * 65536 + k) || []) if (!seen.has(b)) { seen.add(b); res.push(b); } return res; };
  // room on the ground: to the nearest collider (and lane: a road box counts, its 0.6 m pad keeps a trunk off the kerb)
  const clearance = (x, z, R = 6, skipReach = true) => { let m = R; for (const b of near(x, z, R)) { if (skipReach && b.reach) continue; m = Math.min(m, boxDist(b, x, z) + (b.road ? 0.6 : 0)); } return m; };
  const roofRoom = (x, z, R = 8) => { let m = R; for (const b of near(x, z, R)) if (b.reach) m = Math.min(m, boxDist(b, x, z)); return m; };
  const taken = [];
  const free = (x, z, rr) => taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) >= tr + rr);
  const push = s => { out.push(s); if (s.r) taken.push([s.at[0], s.at[1], s.r]); };

  // back yards: one tree in the far corner of a yard deep enough (D.yardTree = the share of yards that get one)
  for (const { house: h, ctx } of L.houses) {
    const yd = ctx?.yard?.d || 0;
    if (yd < (D.yardMin ?? 4) || r() > (D.yardTree ?? 0.6)) continue;
    const side = r() < 0.5 ? -1 : 1, lx = side * (h.w / 2 - 1.1), lz = h.d / 2 + yd - 1.2, c = Math.cos(h.facing), s = Math.sin(h.facing);
    const x = h.at[0] + lx * c + lz * s, z = h.at[1] - lx * s + lz * c, rr = clearance(x, z, 3);
    if (rr < 0.45 || !free(x, z, 0.8)) continue;
    push({ kind: 'yard tree', at: [r2(x), r2(z)], r: r2(rr), canopy: r2(roofRoom(x, z)) });
  }
  // street trees on the verges, in the gaps between plots (every D.streetEvery m along each lane edge, both sides)
  if (L.roads) for (const st of L.roads.streets) {
    if (st.tier === 'alley' || st.tier === 'market' || st.square) continue;
    for (let k = 0; k < st.pts.length - 1; k++) {
      const a = st.pts[k], b = st.pts[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, every = D.streetEvery ?? 9;
      for (let u = every / 2; u < len; u += every) for (const sd of [1, -1]) {
        const off = st.width / 2 + (D.verge ?? 1.1), x = a[0] + ux * u - uz * off * sd, z = a[1] + uz * u + ux * off * sd;
        const rr = clearance(x, z, 3);
        if (rr < (D.streetClear ?? 0.9) || !free(x, z, 2.5) || (bounds && (x < bounds[0] || z < bounds[1] || x > bounds[2] || z > bounds[3]))) continue;
        push({ kind: 'street tree', at: [r2(x), r2(z)], r: r2(rr), canopy: r2(roofRoom(x, z)) });
      }
    }
  }
  // planters at each market square's corners (just outside the kerb)
  for (const m of L.markets || []) {
    const [w, d] = m.size, c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = sx * (w / 2 + 0.9), lz = sz * (d / 2 + 0.9), x = m.at[0] + lx * c + lz * s, z = m.at[1] - lx * s + lz * c, rr = clearance(x, z, 2);
      if (rr >= 0.6 && free(x, z, 0.6)) push({ kind: 'planter', at: [r2(x), r2(z)], r: r2(rr) });
    }
  }
  // open ground: a grid of cells clear of everything by D.openClear m; near houses = a green, else a copse
  const B = bounds || L.roads?.bounds;
  if (B) {
    const homes = L.houses.map(h => h.house.at), townR = D.townReach ?? 22;
    const nearHome = (x, z) => homes.some(([hx, hz]) => Math.abs(hx - x) < townR && Math.abs(hz - z) < townR && Math.hypot(hx - x, hz - z) < townR);
    const cells = [];
    for (let x = B[0] + cell / 2; x < B[2]; x += cell) for (let z = B[1] + cell / 2; z < B[3]; z += cell) {
      if (clearance(x, z, cell, false) < (D.openClear ?? 3) + cell * 0.35) continue;
      if (walls.some(w => w.footprint && pointNearLine(w.footprint.line, x, z, cell + 4))) continue;
      cells.push([x, z, nearHome(x, z) ? 'green' : 'copse']);
    }
    // group neighbouring cells of a kind into patches
    const key = (x, z) => `${Math.round(x * 10)},${Math.round(z * 10)}`, idx = new Map(cells.map((c2, i) => [key(c2[0], c2[1]), i])), seen = new Set();
    for (let i = 0; i < cells.length; i++) {
      if (seen.has(i)) continue;
      const kind = cells[i][2], patch = [], stack = [i]; seen.add(i);
      while (stack.length) {
        const j = stack.pop(), [x, z] = cells[j]; patch.push([r2(x), r2(z)]);
        for (const [dx, dz] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) { const q = idx.get(key(x + dx, z + dz)); if (q != null && !seen.has(q) && cells[q][2] === kind) { seen.add(q); stack.push(q); } }
      }
      if (patch.length < (kind === 'green' ? (D.greenMin ?? 3) : (D.copseMin ?? 4))) continue;
      const cx = patch.reduce((a, p) => a + p[0], 0) / patch.length, cz = patch.reduce((a, p) => a + p[1], 0) / patch.length;
      out.push({ kind, at: [r2(cx), r2(cz)], cells: patch, cell, area: patch.length * cell * cell });
    }
  }
  // the foot of a town wall, outside it
  for (const w of walls) {
    const line = w.footprint?.outer; if (!line) continue;
    const gates = (w.gates || []).map(g => g.centre || g.at);
    for (let i = 0; i < line.length; i++) {
      const a = line[i], b = line[(i + 1) % line.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 4; u < len - 2; u += D.wallEvery ?? 9) {
        const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, x = a[0] + ux * u + uz * 2.2, z = a[1] + uz * u - ux * 2.2;   // (the outer ring runs anticlockwise: its right is outside)
        if (gates.some(g => Math.hypot(g[0] - x, g[1] - z) < 9)) continue;
        const rr = clearance(x, z, 2);
        if (rr >= 0.8 && free(x, z, 1)) push({ kind: 'wall foot', at: [r2(x), r2(z)], r: r2(rr) });
      }
    }
  }
  return out;
}

function pointNearLine(line, x, z, d) {
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[(i + 1) % line.length], ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / L2));
    if (Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < d) return true;
  }
  return false;
}
export { insideBox, boxesOverlap };
