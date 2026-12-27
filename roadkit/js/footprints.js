// Road Kit — buildings on real footprints (map data or drawn lots), US style. Pure: node, a Web Worker or the page.
//
//   buildFootprints(list, { groundAt, seed }) → parts { p, u, a, c, i, n } (Float32Array / Uint32Array; one mesh)
//     list: [{ ring: [[x, z]…] (counter-clockwise seen from above, x east / z south), height, levels, use, id? }]
//     use: house · apartments · shop · office · industrial · civic · school · church · garage · shed · tower · farm ·
//          hotel · hospital · stadium · roof (the facade family; anything else reads as a shop)
//   Walls are one quad per footprint edge and band (ground floor / upper floors): `u` counts bays along the wall, `v`
//   storeys up it, `a` is the facade cell in the atlas (FACADE below), so the shader repeats one bay × one storey tile
//   (footprints3d.js). Houses, sheds, barns and churches on a near-rectangular footprint get a pitched roof (gable or
//   hip, 30°, eaves overhanging); everything else a flat roof with a low parapet. The foundation reaches down to the
//   lowest ground under the footprint, so nothing floats on a slope.
//   FACADE: the atlas cells (4 × 4; paint.js paintFacadeAtlas paints them in the same order).
export const FACADE = {
  siding: 0, brick: 1, stucco: 2, glass: 3,
  storefront: 4, ribbon: 5, metal: 6, rollup: 7,
  sidingDoor: 8, brickDoor: 9, stuccoDoor: 10, concrete: 11,
  shingles: 12, flatroof: 13, balcony: 14, stone: 15,
};
export const CELLS = 4;
const cellUV = c => [(c % CELLS) / CELLS, Math.floor(c / CELLS) / CELLS];

/** Families: ground floor cell, upper floors cell, door cell, storey height, bay width, tints. */
const FAMILY = {
  house: { ground: 'siding', upper: 'siding', door: 'sidingDoor', storey: 2.9, bay: 3.4, tints: ['#f2efe6', '#e6dcc6', '#cfd8d4', '#d9cbb4', '#c9d3dc', '#e8e0d0', '#b9c7b0', '#efe3c8', '#d6c3a8'] },
  apartments: { ground: 'stucco', upper: ['balcony', 'stucco', 'siding', 'brick', 'stucco'], door: 'stuccoDoor', storey: 3.0, bay: 3.8, tints: ['#efe6d6', '#e2d6c0', '#d8d0c4', '#e9dccb', '#cfc6b8'] },
  shop: { ground: 'storefront', upper: ['brick', 'stucco', 'brick', 'ribbon'], door: 'storefront', storey: 4.2, bay: 4.2, tints: ['#ffffff', '#f4e9e0', '#e9e4dc', '#fff4e8'] },
  office: { ground: 'storefront', upper: ['ribbon', 'glass', 'brick', 'ribbon', 'stucco'], door: 'storefront', storey: 3.8, bay: 3.6, tints: ['#ffffff', '#ebe7df', '#dcdfe3', '#f1ebe2'] },
  tower: { ground: 'storefront', upper: 'glass', door: 'storefront', storey: 3.8, bay: 3.2, tints: ['#ffffff', '#e3ecf2', '#eef2f2'] },
  hotel: { ground: 'storefront', upper: ['balcony', 'ribbon', 'stucco'], door: 'storefront', storey: 3.2, bay: 3.6, tints: ['#f2ebe0', '#e2e6ea'] },
  hospital: { ground: 'ribbon', upper: 'ribbon', door: 'ribbon', storey: 3.8, bay: 3.6, tints: ['#f4f2ee', '#e8e6e0'] },
  industrial: { ground: 'rollup', upper: 'metal', door: 'rollup', storey: 7, bay: 6, tints: ['#d7d9d6', '#c4c9c9', '#d9d0bf', '#b8c2c8', '#e2ddd2'] },
  civic: { ground: 'brick', upper: ['brick', 'stone', 'ribbon'], door: 'brickDoor', storey: 3.8, bay: 3.8, tints: ['#ffffff', '#f2e8e0', '#e6ddd5'] },
  school: { ground: 'brick', upper: ['brick', 'ribbon', 'stucco'], door: 'brickDoor', storey: 3.6, bay: 3.8, tints: ['#ffffff', '#efe2d6', '#e4d8cc'] },
  church: { ground: 'stone', upper: 'stone', door: 'stone', storey: 8, bay: 4, tints: ['#ffffff', '#eee8dd', '#e3dccf'] },
  garage: { ground: 'concrete', upper: 'concrete', door: 'rollup', storey: 2.8, bay: 3.2, tints: ['#e6e2da', '#d8d3c8'] },
  shed: { ground: 'siding', upper: 'siding', door: 'siding', storey: 2.6, bay: 3, tints: ['#d6c7a8', '#c3b49a', '#e0d8c4', '#b9a88c'] },
  farm: { ground: 'metal', upper: 'metal', door: 'rollup', storey: 6.5, bay: 5, tints: ['#a8473a', '#b9b3a3', '#9a3d33', '#cfcbc0'] },
  stadium: { ground: 'concrete', upper: 'concrete', door: 'concrete', storey: 7, bay: 6, tints: ['#e7e4dc', '#d8d6d0'] },
  roof: { ground: 'concrete', upper: 'concrete', door: 'concrete', storey: 4.5, bay: 6, tints: ['#cfcac0'] },
};
const PITCHED = new Set(['house', 'shed', 'farm', 'church', 'garage']);
// pitched roofs: asphalt shingles (greys, browns, a few weathered reds); flat roofs: light membranes and gravel
const ROOF_TINTS = ['#5a5550', '#6b5d52', '#4a4f55', '#7a6a5a', '#5c6156', '#3f4246', '#8a5a48'];
const FLAT_TINTS = ['#d8d6d0', '#c8c5bd', '#b3b0a8', '#e6e4de', '#9f9c94', '#c2bdb2'];

function rng(seed) { let s = (seed >>> 0) || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0, ((s >>> 0) % 1e9) / 1e9); }
const hex = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => Math.pow(v, 2.2)); };

/** Ear clipping (counter-clockwise ring seen from above in x / z with z south → clockwise in x / −z; either works). */
export function triangulate(ring) {
  const n = ring.length; if (n < 3) return [];
  let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  const sgn = area >= 0 ? 1 : -1;
  const idx = ring.map((_, i) => i), out = [];
  const cross = (a, b, c) => ((ring[b][0] - ring[a][0]) * (ring[c][1] - ring[a][1]) - (ring[b][1] - ring[a][1]) * (ring[c][0] - ring[a][0])) * sgn;
  const inside = (p, a, b, c) => { const d1 = (ring[b][0] - ring[a][0]) * (p[1] - ring[a][1]) - (ring[b][1] - ring[a][1]) * (p[0] - ring[a][0]), d2 = (ring[c][0] - ring[b][0]) * (p[1] - ring[b][1]) - (ring[c][1] - ring[b][1]) * (p[0] - ring[b][0]), d3 = (ring[a][0] - ring[c][0]) * (p[1] - ring[c][1]) - (ring[a][1] - ring[c][1]) * (p[0] - ring[c][0]); return sgn * d1 > 0 && sgn * d2 > 0 && sgn * d3 > 0; };
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
      if (cross(a, b, c) <= 1e-9) continue;
      let ok = true;
      for (const q of idx) if (q !== a && q !== b && q !== c && inside(ring[q], a, b, c)) { ok = false; break; }
      if (!ok) continue;
      out.push(a, b, c); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return out;
}

/** The smallest-area rectangle round a ring: { cx, cz, ux, uz (long axis), L, W, fill (ring area / rect area) }. */
export function orientedBox(ring) {
  let best = null, area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  area = Math.abs(area) / 2;
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of ring) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  let { ux, uz, u0, u1, v0, v1 } = best;
  if (v1 - v0 > u1 - u0) { [ux, uz] = [-uz, ux]; [u0, u1, v0, v1] = [v0, v1, -u1, -u0]; }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  return { cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, L: u1 - u0, W: v1 - v0, fill: area / best.A, area };
}

export function buildFootprints(list, { groundAt = () => 0, seed = 1 } = {}) {
  const p = [], u = [], a = [], c = [], i = [], nrm = [];
  const V = (x, y, z, uu, vv, cell, col, nx, ny, nz) => { const [ax, ay] = cellUV(cell); p.push(x, y, z); u.push(uu, vv); a.push(ax, ay); c.push(col[0], col[1], col[2]); nrm.push(nx, ny, nz); return p.length / 3 - 1; };
  const quad = (A, B, C, D) => i.push(A, B, C, A, C, D);
  let walls = 0, roofs = 0, pitched = 0;
  for (const b of list) {
    const ring = b.ring; if (!ring || ring.length < 3) continue;
    const F = FAMILY[b.use] || FAMILY.shop;
    const r = rng((b.id ?? 0) * 7919 + seed + ring.length * 131 + Math.round(ring[0][0] * 10) * 3 + Math.round(ring[0][1] * 10));
    const tint = hex(F.tints[Math.floor(r() * F.tints.length)]);
    // one facade for the upper floors, picked per building from the family's (so a street is not one building copied)
    const upperName = Array.isArray(F.upper) ? F.upper[Math.floor(r() * F.upper.length)] : F.upper;
    const doorName = upperName === 'brick' && F.door === 'stuccoDoor' ? 'brickDoor' : upperName === 'siding' && F.door === 'stuccoDoor' ? 'sidingDoor' : F.door;
    const gs = ring.map(q => groundAt(q[0], q[1]));
    const g0 = Math.min(...gs) - 0.4, gTop = Math.max(...gs);
    const levels = Math.max(1, b.levels || Math.round(b.height / F.storey) || 1);
    const storey = Math.max(2.4, (b.height || levels * F.storey) / levels);
    const H = gTop + 0.15 + levels * storey;               // eaves / roof deck
    const groundBand = (b.use === 'shop' || b.use === 'office' || b.use === 'tower' || b.use === 'hotel') && levels >= 1;
    const ob = PITCHED.has(b.use) && ring.length <= 10 ? orientedBox(ring) : null;
    const pitch = ob && ob.fill > 0.8 && ob.W < 26 && b.use !== 'garage' ? 0.58 : 0;     // tan 30°
    // the longest edge carries the door
    let door = 0, dl = 0;
    for (let k = 0; k < ring.length; k++) { const q = ring[k], s = ring[(k + 1) % ring.length], L = Math.hypot(s[0] - q[0], s[1] - q[1]); if (L > dl) { dl = L; door = k; } }
    for (let k = 0; k < ring.length; k++) {
      const q = ring[k], s = ring[(k + 1) % ring.length], L = Math.hypot(s[0] - q[0], s[1] - q[1]);
      if (L < 0.3) continue;
      // outward normal: the ring runs counter-clockwise seen from above (z south) → outward is (dz, −dx) / L
      const nx = (s[1] - q[1]) / L, nz = -(s[0] - q[0]) / L;
      const bays = Math.max(1, Math.round(L / F.bay));
      const blank = L < 2.2;
      const bands = [];
      const gTopEdge = Math.max(gs[k], gs[(k + 1) % ring.length]) + 0.15;
      if (groundBand) { bands.push([g0, gTopEdge + storey, F.ground, -(gTopEdge - g0) / storey]); if (levels > 1) bands.push([gTopEdge + storey, H, upperName, 1]); }
      else if (k === door) { bands.push([g0, gTopEdge + storey, doorName, -(gTopEdge - g0) / storey]); if (H > gTopEdge + storey + 0.1) bands.push([gTopEdge + storey, H, upperName, 1]); }
      else bands.push([g0, H, upperName, -(gTopEdge - g0) / storey]);
      for (const [y0, y1, cellName, v0] of bands) {
        const cell = blank ? FACADE.concrete : FACADE[cellName];
        const vv1 = v0 + (y1 - y0) / storey;
        const A = V(q[0], y0, q[1], 0, v0, cell, tint, nx, 0, nz), B = V(s[0], y0, s[1], bays, v0, cell, tint, nx, 0, nz);
        const C = V(s[0], y1, s[1], bays, vv1, cell, tint, nx, 0, nz), D = V(q[0], y1, q[1], 0, vv1, cell, tint, nx, 0, nz);
        quad(A, D, C, B); walls++;     // outward (three.js fronts are counter-clockwise seen from outside)
      }
    }
    const flat = !pitch && b.use !== 'house';
    const roofTint = hex((flat ? FLAT_TINTS : ROOF_TINTS)[Math.floor(r() * (flat ? FLAT_TINTS : ROOF_TINTS).length)]);
    if (pitch) {
      // a gable (long houses) or hip roof on the footprint's rectangle, eaves 0.45 m out
      const o = 0.45, hl = ob.L / 2 + o, hw = ob.W / 2 + o, rise = (ob.W / 2) * pitch, hip = b.use === 'house' && r() < 0.45 ? Math.min(hl * 0.6, ob.W / 2) : 0;
      const P = (al, ac, y) => [ob.cx + ob.ux * al - ob.uz * ac, y, ob.cz + ob.uz * al + ob.ux * ac];
      const e = [P(-hl, -hw, H), P(hl, -hw, H), P(hl, hw, H), P(-hl, hw, H)];
      const r0 = P(-hl + hip, 0, H + rise), r1 = P(hl - hip, 0, H + rise);
      const sh = FACADE.shingles, tile = 1.6;
      const slope = (pts, n) => { const ids = pts.map(q => V(q[0], q[1], q[2], ((q[0] - ob.cx) * ob.ux + (q[2] - ob.cz) * ob.uz) / tile, (Math.hypot((q[0] - ob.cx) * -ob.uz + (q[2] - ob.cz) * ob.ux, q[1] - H)) / tile, sh, roofTint, n[0], n[1], n[2])); if (ids.length === 4) quad(ids[0], ids[3], ids[2], ids[1]); else i.push(ids[0], ids[2], ids[1]); };
      const ny = 1 / Math.hypot(1, pitch), side = pitch / Math.hypot(1, pitch);
      // the ring runs counter-clockwise from above; slopes facing −across and +across
      slope([e[0], e[1], r1, r0], [ob.uz * side, ny, -ob.ux * side]);
      slope([e[2], e[3], r0, r1], [-ob.uz * side, ny, ob.ux * side]);
      if (hip > 0) { slope([e[1], e[2], r1], [ob.ux * side, ny, ob.uz * side]); slope([e[3], e[0], r0], [-ob.ux * side, ny, -ob.uz * side]); }
      else {
        // gable ends: a wall triangle over each short side (siding)
        for (const [A, B, R, sgn] of [[P(hl - o, -hw + o, H), P(hl - o, hw - o, H), P(hl - o, 0, H + rise), 1], [P(-hl + o, hw - o, H), P(-hl + o, -hw + o, H), P(-hl + o, 0, H + rise), -1]]) {
          const cell = FACADE[upperName] ?? FACADE.siding;
          const ia = V(A[0], A[1], A[2], 0, levels, cell, tint, ob.ux * sgn, 0, ob.uz * sgn), ib = V(B[0], B[1], B[2], ob.W / F.bay, levels, cell, tint, ob.ux * sgn, 0, ob.uz * sgn), ir = V(R[0], R[1], R[2], ob.W / F.bay / 2, levels + rise / storey, cell, tint, ob.ux * sgn, 0, ob.uz * sgn);
          i.push(ia, ir, ib);
        }
        // the open triangle under the eave overhang is hidden by the slopes; underside of the eaves
      }
      pitched++;
    } else {
      // flat roof + a parapet lip
      const tri = triangulate(ring);
      const roofCell = b.use === 'house' ? FACADE.shingles : FACADE.flatroof, lip = b.use === 'house' || b.use === 'shed' ? 0 : 0.7;
      const base = p.length / 3;
      for (const q of ring) V(q[0], H + lip * 0.15, q[1], q[0] / 6, q[1] / 6, roofCell, roofTint, 0, 1, 0);
      for (let t = 0; t < tri.length; t += 3) i.push(base + tri[t], base + tri[t + 2], base + tri[t + 1]);
      if (lip) for (let k = 0; k < ring.length; k++) {
        const q = ring[k], s = ring[(k + 1) % ring.length], L = Math.hypot(s[0] - q[0], s[1] - q[1]); if (L < 0.3) continue;
        const nx = (s[1] - q[1]) / L, nz = -(s[0] - q[0]) / L;
        const A = V(q[0], H, q[1], 0, 0, FACADE.concrete, tint, nx, 0, nz), B = V(s[0], H, s[1], L / 4, 0, FACADE.concrete, tint, nx, 0, nz), C = V(s[0], H + lip, s[1], L / 4, 0.2, FACADE.concrete, tint, nx, 0, nz), D = V(q[0], H + lip, q[1], 0, 0.2, FACADE.concrete, tint, nx, 0, nz);
        quad(A, D, C, B);
        // the inner face of the lip
        const A2 = V(q[0], H, q[1], 0, 0, FACADE.concrete, tint, -nx, 0, -nz), B2 = V(s[0], H, s[1], L / 4, 0, FACADE.concrete, tint, -nx, 0, -nz), C2 = V(s[0], H + lip, s[1], L / 4, 0.2, FACADE.concrete, tint, -nx, 0, -nz), D2 = V(q[0], H + lip, q[1], 0, 0.2, FACADE.concrete, tint, -nx, 0, -nz);
        quad(A2, B2, C2, D2);
      }
    }
    roofs++;
  }
  return { p: Float32Array.from(p), u: Float32Array.from(u), a: Float32Array.from(a), c: Float32Array.from(c), n: Float32Array.from(nrm), i: Uint32Array.from(i), stats: { buildings: roofs, walls, pitched } };
}
