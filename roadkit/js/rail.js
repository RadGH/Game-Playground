// Road Kit — railway level crossings with Transit Kit. Pure. Road Kit works in metres, Transit Kit in 16 m tiles.
//
//   const L = layRailLine(graph, net, T, { from, to, via?, kind })   a Transit Kit track laid in metres (converted), its
//     heights pressed to each road it crosses at grade (rail head just above the road, the change spread at the
//     line's grade) → { edge, crossings: [{ id, x, z, y, road (edge id), sRoad, sRail (tiles), angle }] }
//   crossingActive(crossing, poses, graph) → true while a train is near or on it (lights, gates, traffic held)
//   railStopsFor(G, crossings) → Map(lane link → [{ s, id }])   where each road lane meets each crossing
// Road side (Road Kit): stop bars, an X with R R on each approach, advance warning signs, crossbucks, flashing lights
// and gates (furniture + props), a rubber crossing panel; traffic stops while a crossing is active.
// Rail side (Transit Kit): the track and the trains (drawn ×16 in the road scene).
import { layTrack } from '../../transitkit/js/lay.js';
import { segCross } from './curve.js';

export const TILE = 16;
const RAIL_DROP = 0.03;          // tiles: the track's profile sits this far under the road, so the rail heads are flush

export function layRailLine(graph, net, T, { from, to, via = null, kind = 'regional', name = 'Freight line' } = {}) {
  const g = (x, z) => T.heightAt(x * TILE, z * TILE) / TILE;
  const w = (x, z) => { const v = T.waterAt(x * TILE, z * TILE); return typeof v === 'number' ? v / TILE : v; };
  const r = layTrack({ from: { x: from.x / TILE, z: from.z / TILE, ...(from.heading != null ? { heading: from.heading } : {}) }, to: { x: to.x / TILE, z: to.z / TILE }, kind, groundAt: g, waterAt: w });
  if (!r.plan.pieces.length) return { ok: false, why: r.why };
  const samples = r.samples, ys = Float32Array.from(r.profile.y), kinds = r.profile.kind.slice();
  // find the crossings with roads (in metres)
  const pts = samples.map(p => ({ x: p.x * TILE, z: p.z * TILE, s: p.s * TILE, heading: p.heading }));
  const crossings = [];
  for (const e of net.edges()) {
    for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j + 1 < e.pts.length; j++) {
      const c = segCross(pts[i], pts[i + 1], e.pts[j], e.pts[j + 1]);
      if (!c) continue;
      const sRail = (pts[i].s + (pts[i + 1].s - pts[i].s) * c.t) / TILE, sRoad = e.pts[j].s + (e.pts[j + 1].s - e.pts[j].s) * c.u;
      const yRoad = e.ys[j] + (e.ys[j + 1] - e.ys[j]) * c.u;
      const yRail = (ys[i] + (ys[i + 1] - ys[i]) * c.t) * TILE;
      if (Math.abs(yRail - yRoad) > 6 || kinds[i] === 'bridge' || kinds[i] === 'tunnel' || e.kinds[j] === 'bridge') continue;   // a bridge: no crossing
      if (crossings.some(o => Math.hypot(o.x - c.x, o.z - c.z) < 5)) continue;
      let a = Math.abs(Math.atan2(Math.sin(pts[i].heading - e.pts[j].heading), Math.cos(pts[i].heading - e.pts[j].heading)));
      a = Math.min(a, Math.PI - a);
      crossings.push({ id: 'X' + (crossings.length + 1), x: c.x, z: c.z, y: yRoad, road: e.id, sRoad, sRail, angle: a, roadKind: e.kind });
    }
  }
  // press the rail to each crossing road's height (pinned), the rest kept within the line's grade from the pins
  const G = 0.025, pin = new Map();
  for (const c of crossings) for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i].s - c.sRail) <= 0.45) pin.set(i, c.y / TILE - RAIL_DROP);
  for (const [i, v] of pin) ys[i] = v;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < samples.length; i++) if (!pin.has(i)) { const d = G * (samples[i].s - samples[i - 1].s); ys[i] = Math.min(ys[i - 1] + d, Math.max(ys[i - 1] - d, ys[i])); }
    for (let i = samples.length - 2; i >= 0; i--) if (!pin.has(i)) { const d = G * (samples[i + 1].s - samples[i].s); ys[i] = Math.min(ys[i + 1] + d, Math.max(ys[i + 1] - d, ys[i])); }
  }
  // re-judge bridge / ground where the heights moved
  for (let i = 0; i < samples.length; i++) { const gr = g(samples[i].x, samples[i].z); if (kinds[i] !== 'tunnel') kinds[i] = ys[i] - gr > 0.35 ? 'bridge' : ys[i] - gr > 0.03 ? 'fill' : gr - ys[i] > 0.03 ? 'cut' : 'ground'; }
  const edge = graph.addTrack({ pieces: r.plan.pieces, ys, kinds, kind });
  return { ok: true, edge, crossings, name };
}

/** Is a train near (or on) the crossing? poses: Transit Kit poses (tiles). Lights start ~25 s before a train arrives. */
export function crossingActive(c, poses, trains) {
  const cx = c.x / TILE, cz = c.z / TILE;
  for (const p of poses) {
    const d = Math.hypot(p.x - cx, p.z - cz);
    if (d < 1.4) return true;                                     // on it
    const v = (p.v || 0) / 3.6 / TILE;                             // tiles a second
    if (p.car === 0 && d < Math.max(2.2, v * 25)) {
      // only when heading toward it
      const hx = Math.cos(p.heading), hz = Math.sin(p.heading);
      if ((cx - p.x) * hx + (cz - p.z) * hz > 0) return true;
    }
  }
  void trains;
  return false;
}

/** Where each road lane meets each crossing (distance along the lane link, metres). */
export function railStopsFor(G, crossings) {
  const out = new Map();
  for (const l of G.links) {
    if (l.kind !== 'lane') continue;
    for (const c of crossings) {
      if (c.road !== l.edge) continue;
      let best = null;
      for (let i = 0; i < l.cum.length; i++) { const d = Math.hypot(l.pts[i * 3] - c.x, l.pts[i * 3 + 2] - c.z); if (!best || d < best.d) best = { d, s: l.cum[i] }; }
      if (best && best.d < 14) { if (!out.has(l.id)) out.set(l.id, []); out.get(l.id).push({ s: best.s, id: c.id }); }
    }
  }
  return out;
}
