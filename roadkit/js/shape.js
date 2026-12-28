// Road Kit — the ground pressed to the roads, and "what is under my wheels here". Pure.
//
//   const S = shapeGround(net, { geos })     S.heightAt(x, z, h)  ground height h moved to sit just under the roads
//                                            (flat under a road and its sidewalks, cuttings and embankments blending out
//                                            at 1 : 1.8; untouched under bridges and over tunnels)
//                                            S.portals → [{ x, z, y, h, dir, L, R, top }] tunnel mouths (dir +1: the tube runs on
//                                            along h; L / R the opening's offsets, top its height over the road)
//   const Q = surfaceQuery(net, groundAt)    Q.at(x, z) → { y, on: 'road'|'walk'|'ground', edge?, s?, o? }  (the top surface)
//                                            Q.at(x, z, nearY) → the surface nearest a walker / car at height nearY (under an
//                                            overpass you stay on the road below; on the deck you stay on the deck)
//                                            Q.near(x, z, r) → edges whose samples are within r
const SURF = new Set(['ground', 'cut', 'fill']);
const CELL = 16;

export function shapeGround(net, { geos = null, bed = 0.12, slope = 0.55, pad = 2.6, maxRise = 14 } = {}) {
  // every bed point is listed in each cell it can reach, so a ground vertex looks in its own cell only
  const cells = new Map();
  const key = (i, j) => i * 65536 + j;
  const add = p => {
    const reach = p.half + p.seg + maxRise / slope;
    const i0 = Math.floor((p.x - reach) / CELL), i1 = Math.floor((p.x + reach) / CELL), j0 = Math.floor((p.z - reach) / CELL), j1 = Math.floor((p.z + reach) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(p); }
  };
  for (const e of net.edges()) {
    const half = e.sec.half + pad;
    for (let i = 0; i < e.pts.length; i += 1) {
      if (!SURF.has(e.kinds[i])) continue;
      const p = e.pts[i];
      add({ x: p.x, z: p.z, y: e.ys[i] - bed, half, hx: Math.cos(p.heading), hz: Math.sin(p.heading), seg: 1.1 });
    }
  }
  // tunnels: the hill is kept over the tube (a road's cutting must not dig a trench over it), and each portal is listed
  // so the drawn ground can leave the mouth open (view.js discards ground inside the opening)
  const over = [], portals = [];
  for (const e of net.edges()) {
    const tun = (e.spans || []).filter(sp => sp.kind === 'tunnel');
    if (!tun.length) continue;
    const L = e.sec.left - 0.6, R = e.sec.right + 0.6, w = R - L, top = 5.6 + Math.min(3.2, w * 0.18) + 2.4;
    for (let i = 0; i < e.pts.length; i++) {
      if (e.kinds[i] !== 'tunnel') continue;
      const p = e.pts[i], prev = e.pts[Math.max(0, i - 1)], next = e.pts[Math.min(e.pts.length - 1, i + 1)];
      over.push({ x: p.x, z: p.z, y: e.ys[i] + top, half: e.sec.half + pad, hx: Math.cos(p.heading), hz: Math.sin(p.heading), seg: Math.max(0.6, Math.hypot(next.x - prev.x, next.z - prev.z) / 4 + 0.05) });
    }
    for (const sp of tun) for (const [s0, dir] of [[sp.s0, 1], [sp.s1, -1]]) {
      if (s0 < 0.5 || s0 > e.length - 0.5) continue;
      const q = net.pointAt(e, s0);
      portals.push({ x: q.x, z: q.z, y: q.y, h: q.heading, dir, L, R, top });
    }
  }
  const overCells = new Map();
  for (const p of over) {
    const reach = p.half + p.seg + maxRise / slope;
    for (let i = Math.floor((p.x - reach) / CELL); i <= Math.floor((p.x + reach) / CELL); i++) for (let j = Math.floor((p.z - reach) / CELL); j <= Math.floor((p.z + reach) / CELL); j++) { const k = key(i, j); let l = overCells.get(k); if (!l) overCells.set(k, l = []); l.push(p); }
  }
  for (const n of net.nodes()) {
    if (n.legs < 2) continue;
    const g = geos?.get(n.id);
    let r = 8;
    if (g) for (const lg of g.legs) if (lg.mouthL) r = Math.max(r, Math.hypot(lg.mouthL.x - n.x, lg.mouthL.z - n.z) + 3, Math.hypot(lg.mouthR.x - n.x, lg.mouthR.z - n.z) + 3);
    // the junction's own road surface reaches its curb returns: the bed covers the whole outline (a wide avenue's corner
    // used to leave the ground poking up through the pad, 2026-12-27 map roads)
    if (g?.outline?.length) for (const p of g.outline) r = Math.max(r, Math.hypot(p.x - n.x, p.z - n.z) + 1.5);
    if (n.type === 'roundabout') r = Math.max(r, (n.r || 18) + 6);
    add({ x: n.x, z: n.z, y: n.y - bed, half: r, hx: 1, hz: 0, seg: 0, round: true });
  }
  const near = [];
  function heightAt(x, z, h) {
    const list = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return h;
    near.length = 0;
    for (const p of list) {
      const ox = x - p.x, oz = z - p.z;
      const al = ox * p.hx + oz * p.hz;
      const d = p.round ? Math.hypot(ox, oz) : Math.hypot(Math.max(0, Math.abs(al) - p.seg), ox * -p.hz + oz * p.hx);
      const w = Math.max(0, d - p.half) * slope;
      if (w > maxRise) continue;
      near.push(d, w, p.y);
    }
    if (!near.length) return h;
    // the farthest first, the nearest last: the nearest road's bed wins where they disagree
    const idx = []; for (let k = 0; k < near.length; k += 3) idx.push(k);
    idx.sort((a, b) => near[b] - near[a]);
    let out = h;
    for (const k of idx) { const w = near[k + 1], y = near[k + 2]; out = Math.min(y + w, Math.max(y - w, out)); }
    // over a tunnel: never lower than the tube's top (falling away at the cutting's slope beside it)
    const ol = overCells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (ol) for (const p of ol) {
      const ox = x - p.x, oz = z - p.z, al = ox * p.hx + oz * p.hz;
      if (Math.abs(al) > p.seg) continue;
      const d = Math.abs(ox * -p.hz + oz * p.hx), lift = p.y - Math.max(0, d - p.half) * slope;
      if (lift > out) out = lift;
    }
    return out;
  }
  return { heightAt, portals, touches: (x0, z0, x1, z1) => { for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) if (cells.has(key(i, j))) return true; return false; } };
}

/** The top surface at a point: a road deck / junction, a sidewalk, or the ground. */
export function surfaceQuery(net, groundAt, { geos = null } = {}) {
  const grid = new Map();
  for (const e of net.edges()) {
    for (let i = 0; i + 1 < e.pts.length; i++) {
      const a = e.pts[i];
      const k = Math.floor(a.x / CELL) + ',' + Math.floor(a.z / CELL);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([e, i]);
    }
  }
  function at(x, z, nearY = null) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = null;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const list = grid.get((cx + dx) + ',' + (cz + dz));
      if (!list) continue;
      for (const [e, i] of list) {
        const a = e.pts[i], b = e.pts[i + 1];
        const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / L2)) : 0;
        const px = a.x + vx * t, pz = a.z + vz * t, d = Math.hypot(x - px, z - pz);
        if (d > e.sec.half + 0.3) continue;
        const y = e.ys[i] + (e.ys[i + 1] - e.ys[i]) * t;
        // prefer the highest deck under the point (an overpass over a road)
        const better = !best ? true : nearY != null ? (Math.abs(y - nearY) + 0.05 * d < Math.abs(best.y - nearY) + 0.05 * best.d) : (y > best.y + 1 || (Math.abs(y - best.y) <= 1 && d < best.d));
        if (better) {
          const L = Math.sqrt(L2) || 1, o = (-(vz) * (x - px) + vx * (z - pz)) / L;
          best = { y, d, edge: e, s: a.s + (b.s - a.s) * t, o, span: e.kinds[i] };
        }
      }
    }
    // under a bridge with nothing but ground below: the ground, not the deck overhead
    if (best && nearY != null && best.span === 'bridge') { const g = groundAt(x, z); if (Math.abs(g - nearY) + 0.5 < Math.abs(best.y - nearY)) best = null; }
    // nodes (junction pads)
    if (best) {
      const band = best.edge.sec.bands.find(b => best.o >= b.o0 && best.o <= b.o1);
      const raised = band && band.raised;
      return { y: best.y + (raised ? 0.15 : 0), on: raised ? 'walk' : 'road', edge: best.edge.id, s: best.s, o: best.o, span: best.span, band: band?.type };
    }
    if (geos) for (const g of geos.values()) {
      if (!g || !g.outline.length) continue;
      const c = g.centre;
      if (Math.hypot(x - c.x, z - c.z) > 60) continue;
      if (inPoly(g.outline, x, z)) return { y: c.y, on: 'road', node: g.node.id };
    }
    return { y: groundAt(x, z), on: 'ground' };
  }
  return { at };
}
function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
